#!/bin/sh
set -ex

cd /app
npm i
bunx --bun playwright install chromium
