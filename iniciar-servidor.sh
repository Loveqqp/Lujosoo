#!/usr/bin/env bash
# ============================================================================
# Inicia Lujoso en tu computadora con base de datos (Mac / Linux).
# Requisito: tener PHP 7.4 o superior instalado (php -v).
# Uso: abre una terminal en esta carpeta y escribe:  ./iniciar-servidor.sh
# Luego abre http://localhost:8000 en tu navegador. Ctrl + C para detenerlo.
# ============================================================================
cd "$(dirname "$0")"
if ! command -v php >/dev/null 2>&1; then
  echo "No se encontró PHP. Instálalo (Mac: brew install php · Ubuntu: sudo apt install php-cli php-sqlite3)."
  exit 1
fi
echo "Lujoso corriendo en http://localhost:8000  (Ctrl + C para detener)"
php -S localhost:8000 router.php
