#!/bin/bash
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Instala Node.js LTS desde https://nodejs.org"; read; exit; }
[ -d node_modules ] || { echo "Instalando por primera vez..."; npm install || { read; exit; }; }
npm run build || { read; exit; }
(sleep 3; open http://localhost:3000) &
node server.js
