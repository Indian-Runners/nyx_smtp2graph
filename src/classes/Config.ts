import fs from 'fs';
import { parse as parseYaml } from 'yaml';
import IPCIDR from 'ip-cidr';

interface IConfig
{
    mode: 'full'|'receive'|'send';
    send?: {
        appReg: {
            /** The tenant name (the part that comes before .onmicrosoft.com) */
            tenant: string,
            /** Entra ID App. registration client ID */
            id: string,
            /** Entra ID App. registration secret */
            secret?: string,
            /** Enrta ID App. registrations client certificate */
            certificate?: {
                thumbprint: string,
                privateKeyPath: string;
            },
        },
        /** Times to retry sending a message when it failed (0 = do not retry) */
        retryLimit?: number;
        /** Minutes between tries */
        retryInterval?: number;
    },
    receive?: {
        /** The port on which the SMTP server will listen (default: 25) */
        port?: number;
        /** Listen for connection on a specific IP */
        listenAddress?: string;
        /** Require a secure (TLS) connection */
        secure?: boolean;
        /** Path to the TLS key file */
        tlsKeyPath?: string;
        /** Path to the TLS certificate file */
        tlsCertPath?: string;
        /** Maximum allowed mail size. Accepts string ending with 'k' (Kilobytes) or 'm' (Megabytes) */
        maxSize?: string;
        /** The banner being shown when a client connects to the STMP server */
        banner?: string;
        /** IP addresses that are allowed to connect. This can contain single addresses or subnets in CIDR format (eg. 192.168.1.0/24) */
        ipWhitelist?: string[];
        /** Only accept those addresses as FROM addresses */
        allowedFrom?: string[];
        /** Only accept those addresses as RCPT addresses */
        allowedRcpt?: string[];
        /** Allows authentication even if connection is not secured first */
        allowInsecureAuth?: boolean;
        /** Require login */
        requireAuth?: boolean;
        users?: {username: string, password: string, allowedFrom?: string[]}[];
        rateLimit?: {
            duration?: number,
            limit?: number;
        };
        authLimit?: {
            duration?: number,
            limit?: number;
        };
    },
    /** Always send from this email address (must be a mailbox, can't be a distribution list */
    forcedSender?: string;
    /** Optional HTTP/HTTPS proxy URL (e.g. http://proxy.example.com:8080) */
    proxy?: string;
}

export class InvalidConfig extends Error { }

export class Config
{
    static #configData: IConfig | undefined;

    /** Check if the config file is valid */
    static validate()
    {
        const isStringValue = (val: any)=>{
            return (typeof val === 'string' && val);
        };

        if(typeof this.mode !== 'string' || !['full','receive','send'].includes(this.mode))
            throw new InvalidConfig('Invalid "mode" config property');

        if(this.mode !== 'receive') // We're also sending?
        {
            if(!isStringValue(this.clientId))
                throw new InvalidConfig('Missing "appReg.id" property');
            else if(!isStringValue(this.clientSecret) && !isStringValue(this.clientCertificateKeyPath) && !isStringValue(this.clientCertificateThumbprint))
                throw new InvalidConfig('Missing "appReg.secret" or "appReg.certificate" property');
            else if(this.clientCertificateKeyPath && !fs.existsSync(this.clientCertificateKeyPath))
                throw new InvalidConfig(`Client key file "${this.clientCertificateKeyPath}" could not be found`);
            else if(!isStringValue(this.clientTenant))
                throw new InvalidConfig('Missing "appReg.tenant" property');
        }
        
        if(this.sendRetryInterval !== undefined && this.sendRetryInterval < 1)
            throw new InvalidConfig('"retryInterval" may not be smaller than 1');
        else if(this.smtpRequireAuth && !this.smtpUsers?.length)
            throw new InvalidConfig('"requireAuth" enabled without users defined');
        else if(this.#config.receive?.maxSize && (typeof this.#config.receive.maxSize !== 'string' || !/^\d+k|m$/i.test(this.#config.receive.maxSize)))
            throw new InvalidConfig('"maxSize" property is invalid');
        else if(this.smtpListenIp && !IPCIDR.isValidAddress(this.smtpListenIp))
            throw new InvalidConfig('"listenAddress" property is invalid');
        else if(this.smtpTlsKeyPath && !fs.existsSync(this.smtpTlsKeyPath))
            throw new InvalidConfig(`Key file "${this.smtpTlsKeyPath}" could not be found`);
        else if(this.smtpTlsCertPath && !fs.existsSync(this.smtpTlsCertPath))
            throw new InvalidConfig(`Cert file "${this.smtpTlsCertPath}" could not be found`);
        else if(this.smtpTlsKeyPath && !this.smtpTlsCertPath)
            throw new InvalidConfig(`Property "tlsKeyPath" is defined without "tlsCertPath"`);
        else if(!this.smtpTlsKeyPath && this.smtpTlsCertPath)
            throw new InvalidConfig(`Property "smtpTlsCertPath" is defined without "tlsKeyPath"`);
        else if(this.smtpRateLimitDuration && typeof this.smtpRateLimitDuration !== 'number')
            throw new InvalidConfig(`Property "receive.rateLimit.duration" should be a number`);
        else if(this.smtpRateLimitLimit && typeof this.smtpRateLimitLimit !== 'number')
            throw new InvalidConfig(`Property "receive.rateLimit.limit" should be a number`);
        else if(this.smtpAuthLimitDuration && typeof this.smtpAuthLimitDuration !== 'number')
            throw new InvalidConfig(`Property "receive.authLimit.duration" should be a number`);
        else if(this.smtpAuthLimitDuration && typeof this.smtpAuthLimitDuration !== 'number')
            throw new InvalidConfig(`Property "receive.authLimit.limit" should be a number`);
    }

    static get mode()
    {
        return this.#config.mode.toLowerCase() as IConfig['mode'];
    }

    static get clientTenant()
    {
        return this.#config.send?.appReg.tenant;
    }

    static get clientId()
    {
        return this.#config.send?.appReg.id;
    }

    static get clientSecret()
    {
        return this.#config.send?.appReg.secret;
    }

    static get clientCertificateThumbprint()
    {
        return this.#config.send?.appReg.certificate?.thumbprint;
    }

    static get clientCertificateKeyPath()
    {
        return this.#config.send?.appReg.certificate?.privateKeyPath;
    }

    static get clientCertificateKey()
    {
        if(this.clientCertificateKeyPath && fs.existsSync(this.clientCertificateKeyPath))
            return fs.readFileSync(this.clientCertificateKeyPath).toString();
    }

    static get sendRetryLimit()
    {
        return this.#config.send?.retryLimit ?? 3;
    }

    static get sendRetryInterval()
    {
        return this.#config.send?.retryInterval ?? 5;
    }

    static get forcedSender()
    {
        return this.#config.forcedSender;
    }

    static get proxyUrl()
    {
        return this.#config.proxy;
    }

    static get smtpPort(): number
    {
        return this.#config.receive?.port ?? 25;
    }

    static get smtpListenIp()
    {
        return this.#config.receive?.listenAddress;
    }

    static get smtpSecure()
    {
        return Boolean(this.#config.receive?.secure);
    }

    static get smtpTlsKeyPath()
    {
        return this.#config.receive?.tlsKeyPath;
    }

    static get smtpTlsKey()
    {
        if(this.smtpTlsKeyPath && fs.existsSync(this.smtpTlsKeyPath))
            return fs.readFileSync(this.smtpTlsKeyPath);
    }

    static get smtpTlsCertPath()
    {
        return this.#config.receive?.tlsCertPath;
    }

    static get smtpTlsCert()
    {
        if(this.smtpTlsCertPath && fs.existsSync(this.smtpTlsCertPath))
            return fs.readFileSync(this.smtpTlsCertPath);
    }

    /** Maximum message size in bytes */
    static get smtpMaxSize(): number | undefined
    {
        const matches = this.#config.receive?.maxSize?/^(\d+)(k|m)$/.exec(this.#config.receive.maxSize.toLowerCase()):undefined;

        if(matches)
        {
            if(matches[2] === 'k')
                return Number(matches[1])*1024;
            else if(matches[2] === 'm')
                return Number(matches[1])*1024*1024;
        }

        return 100*1024*1024; // Default to 100MB
    }

    static get smtpBanner()
    {
        return this.#config.receive?.banner;
    }

    static get smtpAllowInsecureAuth()
    {
        return this.#config.receive?.allowInsecureAuth;
    }

    static get smtpRequireAuth()
    {
        return this.#config.receive?.requireAuth;
    }

    static get smtpUsers()
    {
        return this.#config.receive?.users;
    }

    static get smtpRateLimitDuration()
    {
        return this.#config.receive?.rateLimit?.duration ?? 600;
    }

    static get smtpRateLimitLimit()
    {
        return this.#config.receive?.rateLimit?.limit ?? 10000;
    }

    static get smtpAuthLimitDuration()
    {
        return this.#config.receive?.authLimit?.duration ?? 60;
    }

    static get smtpAuthLimitLimit()
    {
        return this.#config.receive?.authLimit?.limit ?? 10;
    }

    /** Check if an IP address is allowed to connect */
    static isIpAllowed(clientIp: string): boolean
    {
        if(!this.#config.receive?.ipWhitelist) // Setting is undefined? Then all addresses are allowed
            return true;
        else
        {
            for(const whitelisted of this.#config.receive?.ipWhitelist)
            {
                if(IPCIDR.isValidCIDR(whitelisted)) // It's a CIDR?
                {
                    const cidr = new IPCIDR(whitelisted);
                    if(cidr.contains(clientIp))
                        return true;
                }
                else if(whitelisted === clientIp)
                    return true;
            }
        }

        return false;
    }

    /** Check if a FROM address is allowed */
    static isFromAllowed(from: string, username?: string): boolean
    {
        const userAllowed = username?this.#config.receive?.users?.find(user=>user.username===username)?.allowedFrom:undefined;

        if(userAllowed) // There are user specific allowed rules?
            return userAllowed.some(allowed=>allowed.toLowerCase()===from.toLowerCase());
        if(!this.#config.receive?.allowedFrom) // Setting is undefined? Then all addresses are allowed
            return true;
        else
            return this.#config.receive.allowedFrom.some(allowed=>allowed.toLowerCase()===from.toLowerCase());
    }

    /** Check if a RCPT address is allowed */
    static isRcptAllowed(from: string): boolean
    {
        if(!this.#config.receive?.allowedRcpt) // Setting is undefined? Then all addresses are allowed
            return true;
        else
            return this.#config.receive.allowedRcpt.some(allowed=>allowed.toLowerCase()===from.toLowerCase());
    }

    static isUserAllowed(username: string, password: string): boolean
    {
        return Boolean(this.#config.receive?.users?.some(user=>(user.username===username && user.password===password)));
    }

    static get #config(): IConfig
    {
        if(this.#configData === undefined) // We need to load the config first?
        {
            const configFileArgs = process.argv.find(arg=>arg.startsWith('--config=') && arg.length > 9);
            const configFile = configFileArgs?configFileArgs.substring(9):'config.yml';

            try {
                const data = fs.readFileSync(configFile);
                try {
                    this.#configData = parseYaml(data.toString('utf-8'));
                } catch(error: any) {
                    throw `Failed to parse YAML: ${String(error)}`;
                }
            } catch(error: any) {
                throw new Error(`Unable to read config file "${configFile}". ${String(error)}`);
            }

            this.#applyEnv(this.#configData!);
        }

        return this.#configData!;
    }

    /** Override secrets with environment variables (so they don't have to be stored in config.yml) */
    static #applyEnv(config: IConfig)
    {
        const env = (name: string)=>process.env[name] || undefined;

        const tenant = env('SMTP2GRAPH_TENANT');
        const clientId = env('SMTP2GRAPH_CLIENT_ID');
        const clientSecret = env('SMTP2GRAPH_CLIENT_SECRET');
        const thumbprint = env('SMTP2GRAPH_CERT_THUMBPRINT');
        if(tenant || clientId || clientSecret || thumbprint)
        {
            config.send ??= {appReg: {} as any};
            const appReg = config.send.appReg ??= {} as any;
            if(tenant) appReg.tenant = tenant;
            if(clientId) appReg.id = clientId;
            if(clientSecret) appReg.secret = clientSecret;
            if(thumbprint && appReg.certificate) appReg.certificate.thumbprint = thumbprint;
        }

        // SMTP user: replaces the password of the user with the same name, or adds the user
        const smtpUser = env('SMTP2GRAPH_SMTP_USER');
        const smtpPassword = env('SMTP2GRAPH_SMTP_PASSWORD');
        if(smtpUser && smtpPassword)
        {
            config.receive ??= {};
            const users = config.receive.users ??= [];
            const user = users.find(u=>u.username===smtpUser);
            if(user)
                user.password = smtpPassword;
            else
                users.push({username: smtpUser, password: smtpPassword});
        }
    }

}
