#!/bin/sh
set -ex

cd /app
npm i
bunx playwright install chromium
