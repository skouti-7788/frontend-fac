#!/bin/sh
set -eu
. /etc/apache2/envvars

SOURCE_CA="/etc/secrets/tidb-ca.pem"
RUNTIME_CA_DIR="/var/run/secrets"
RUNTIME_CA="${RUNTIME_CA_DIR}/tidb-ca.pem"

if [ "$(id -u)" -ne 0 ]; then
    echo "TLS CA setup must run as root" >&2
    exit 1
fi

if [ ! -e "$SOURCE_CA" ]; then
    echo "TiDB CA source file is missing" >&2
    exit 1
fi

if [ ! -f "$SOURCE_CA" ]; then
    echo "TiDB CA source is not a regular file" >&2
    exit 1
fi

install -d -o root -g www-data -m 0750 "$RUNTIME_CA_DIR"
install -o root -g www-data -m 0640 "$SOURCE_CA" "$RUNTIME_CA"

if [ ! -f "$RUNTIME_CA" ] || ! gosu www-data:www-data test -r "$RUNTIME_CA"; then
    echo "TiDB CA runtime copy is not readable by www-data" >&2
    exit 1
fi

export MYSQL_ATTR_SSL_CA="$RUNTIME_CA"

PORT="${PORT:-10000}"
case "$PORT" in
    ''|*[!0-9]*) echo "PORT must be a numeric port" >&2; exit 1 ;;
esac

sed -i "s/^Listen .*/Listen 0.0.0.0:${PORT}/" /etc/apache2/ports.conf
sed -i "s#<VirtualHost \\*:.*>#<VirtualHost *:${PORT}>#" /etc/apache2/sites-available/000-default.conf

mkdir -p \
    "$APACHE_RUN_DIR" \
    "$APACHE_LOCK_DIR" \
    "$APACHE_LOG_DIR" \
    /var/www/html/storage/framework/cache \
    /var/www/html/storage/framework/sessions \
    /var/www/html/storage/framework/views \
    /var/www/html/storage/logs \
    /var/www/html/bootstrap/cache

chown -R www-data:www-data \
    "$APACHE_RUN_DIR" \
    "$APACHE_LOCK_DIR" \
    "$APACHE_LOG_DIR" \
    /var/www/html/storage \
    /var/www/html/bootstrap/cache

chmod -R ug+rwX \
    /var/www/html/storage \
    /var/www/html/bootstrap/cache

cd /var/www/html

gosu www-data:www-data php artisan package:discover --ansi
gosu www-data:www-data php artisan config:clear --ansi
gosu www-data:www-data php artisan config:cache
gosu www-data:www-data php artisan route:cache
gosu www-data:www-data php artisan view:cache

exec apache2-foreground
