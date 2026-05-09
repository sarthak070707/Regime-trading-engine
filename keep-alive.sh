#!/bin/bash
trap '' SIGHUP SIGTERM SIGINT
cd /home/z/my-project
exec npx next dev -p 3000 2>&1
