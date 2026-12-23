#!/bin/sh
# exec: node receives the stop signal of Docker, and a crash stops the container, which its restart policy starts again
cd /etc/opt/smtp2graph || exit 1
exec node ./server.js
