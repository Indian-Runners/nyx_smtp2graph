import path from 'path';
import winston from 'winston';

export interface ILogMeta extends Record<string, any>
{
    error?: any;
}

// Log folder; override with SMTP2GRAPH_LOGS_DIR (e.g. a mounted volume)
const logsDir = process.env.SMTP2GRAPH_LOGS_DIR || 'logs';

const consoleFormat = winston.format.combine(
    winston.format.colorize(),
    winston.format.timestamp({format: 'YYYY-MM-DD HH:mm:ss'}),
    winston.format.printf((info: any)=>`[${info.timestamp}] [${info.level}]: ${info.message}`),
);

const logger = winston.createLogger({
    level: DEBUG?'verbose':'info',
    format: winston.format.combine(
        winston.format.timestamp({format: 'isoDateTime'}),
        winston.format.json(),
    ),
    transports: [
        new winston.transports.File({filename: path.join(logsDir, 'error.log'), level: 'error', maxsize: 2*1024*1024, maxFiles: 10}),
        new winston.transports.File({filename: path.join(logsDir, 'combined.log'), level: 'info', maxsize: 2*1024*1024, maxFiles: 10}),
        new winston.transports.Console({format: consoleFormat, stderrLevels: ['error']}),
    ],
    exceptionHandlers: [
        new winston.transports.File({filename: path.join(logsDir, 'exceptions.log'), maxsize: 2*1024*1024, maxFiles: 10}),
        new winston.transports.Console({format: consoleFormat}),
    ],
});


export function log(level: 'verbose'|'info'|'warn', msg: string, meta?: ILogMeta): Promise<void>;
export function log(level: 'error', msg: string, meta: Required<ILogMeta>): Promise<void>;
export function log(level: 'verbose'|'info'|'warn'|'error', msg: string, meta?: ILogMeta): Promise<void>
{
    if(meta?.error instanceof Error)
    {
        meta.name = meta.error.name;
        meta.stack = meta.error.stack;
        meta.error = meta.error.message;
    }

    return new Promise<void>((resolve, reject)=>{
        logger.log(level, msg, meta, (err)=>{
            if(err)
                console.error('An error occured while logging!', err);
            else if(DEBUG && meta)
                console.error(meta); // Output metadata when in DEBUG mode
            
            resolve();
        });
    });
}

/**
 * One-line, human readable cause of an error (Graph API body, MSAL error, Error, plain object),
 * capped at 600 characters. Used in log lines.
 */
export function describeError(error: any): string
{
    let text: string;
    try {
        if(error?.response?.data) // Only the response body: never the request config (it holds the Bearer token)
            text = JSON.stringify(error.response.data);
        else
        {
            const message = error?.errorMessage || error?.message;
            const prefixed = message ? (error?.errorCode ? `${error.errorCode}: ` : '') + message : '';
            if(prefixed && !String(prefixed).includes('[object'))
                text = String(prefixed);
            else if(error && typeof error === 'object')
                text = error instanceof Error ? JSON.stringify(error, Object.getOwnPropertyNames(error)) : JSON.stringify(error);
            else
                text = String(error);
        }
    } catch {
        text = String(error);
    }
    return text.replace(/\s+/g, ' ').slice(0, 600);
}

/** Create a `log()` function, but prefix the `msg` with `[prefix] ` */
export function prefixedLog(prefix: string): typeof log
{
    return function(level, msg, meta)
    {
        return log(level as any, `[${prefix}] ${msg}`, meta);
    };
}
