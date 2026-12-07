# GHOST//SWEEP — Hyperliquid Perps y servidor propio

## Estado y arquitectura

La consola conserva Google OAuth y las páginas existentes. `/hyperliquid` permite consultar mercados Perps mainnet, precios medios por WebSocket, valor de cuenta, margen, posiciones, órdenes abiertas y autorizaciones API Wallet. Estas consultas son públicas: no prueban la propiedad de una cuenta ni autorizan cambios. Las peticiones públicas y la conexión de wallet pueden salir del navegador; ya no existe el requisito de tráfico exclusivo del Droplet.

El servicio local `/api/ghost` mantiene autorización independiente para ajustes y comandos. Google no concede acceso a ese servicio. La instalación independiente conserva TanStack Start, Node/Nitro, PM2 y Nginx. La autorización Google del dominio independiente sigue pendiente de configurar y verificar; la página pública `/hyperliquid` no la requiere.

**No hay despliegue verificado en tu servidor ni trading automático habilitado.** Faltan ejecutor Hyperliquid, órdenes protectoras e idempotencia y conciliación comprobadas. Las banderas de entorno no desbloquean operaciones. Los antiguos adaptadores del exchange centralizado permanecen como código inactivo y no se importan desde el arranque; no forman parte de la nueva conexión Web3.

Servidor: `167.99.38.30`. Fuente: https://github.com/tairipascacio-design/synth-trader-console

## Cuenta principal y API Wallet

1. Abre `/hyperliquid` y conecta tu wallet compatible o introduce únicamente la dirección pública de tu cuenta principal o subcuenta.
2. Para autorizar un agente, abre **Autorizar en Hyperliquid**, que dirige a https://app.hyperliquid.xyz/API. La aprobación se firma en el sitio oficial con la wallet principal.
3. Introduce en la consola la dirección pública del agente. Actualiza la cuenta para comprobar si figura autorizado y si no ha vencido.
4. Se guardan solo direcciones públicas en este navegador. **Desconectar** las elimina; no revoca el agente en Hyperliquid. Revócalo desde el sitio oficial si ya no lo necesitas.

La API Wallet firma por la cuenta; no se usa su dirección para consultar saldos. No se solicita ni guarda frase semilla ni clave privada. Aprobar un agente no activa operaciones en este bot. Nunca reutilices un agente revocado: la documentación advierte sobre la eliminación de su estado de nonces. Las lecturas de cuenta cubren Perps estándar del DEX principal; cuentas unificadas/portfolio margin y otros DEX de Perps requieren adaptación adicional. No se muestran saldos multi-red ni se afirma tenerlos integrados.

Documentación oficial: [API Wallets y nonces](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/nonces-and-api-wallets), [Info Perpetuals](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint/perpetuals), [Exchange y firmas](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/exchange-endpoint).

## Instalación en Ubuntu desde Termux

Ejecuta en orden; si un comando falla, detente. Respalda `engine/data` antes de modificar una instalación existente. Nginx sirve la consola en el puerto interno 3000 y la API local en 8787. Ninguno queda abierto al público directamente.

## 1. En Termux: entrar al Droplet

```bash
pkg update -y && pkg install -y openssh
ssh root@167.99.38.30
```

La contraseña o llave SSH es la del Droplet. No es la contraseña del bot.

## 2. En Ubuntu: instalar dependencias

```bash
apt update
apt install -y ca-certificates curl git nginx ufw
curl -fsSL https://deb.nodesource.com/setup_22.x -o /tmp/nodesource-setup.sh
bash /tmp/nodesource-setup.sh
apt install -y nodejs
npm install -g pm2
```

Estos comandos son para Ubuntu y acceso root. Si tu servidor usa otra distribución, detente.

## 3. Permitir SSH y web

```bash
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable
```

No se abren los puertos internos 3000 ni 8787.

## 4. Descargar el proyecto

```bash
git clone https://github.com/tairipascacio-design/synth-trader-console.git /opt/ghost-sweep
cd /opt/ghost-sweep
```

Si el repositorio es privado, GitHub pide tu usuario y un token con acceso a este repositorio, no tu contraseña de GitHub. No pegues el token en el chat ni en la dirección. Si la carpeta ya existe, no repitas git clone.

## 5. Instalar y comprobar

```bash
npm install
npm run build:droplet
test -f .output/server/index.mjs
cd /opt/ghost-sweep/engine
npm install
npm test
```

Si cualquier comando falla, detente y envía el error sin secretos; no sigas al siguiente paso.

## 6. Preparar ajustes del servidor

```bash
cp -n .env.example .env
chmod 600 .env
sed -i 's/^COOKIE_SECURE=.*/COOKIE_SECURE=0/' .env
```

Sin dominio, usa el túnel SSH del paso 11. Hyperliquid se consulta desde la consola Web3 sin claves privadas; el bot no opera.

## 7. Crear el operador de la API local

```bash
read -r -p "Correo del operador de la API local: " OPERATOR_EMAIL
npm run operator -- "$OPERATOR_EMAIL"
unset OPERATOR_EMAIL
cd /opt/ghost-sweep
```

Esta cuenta protege los ajustes del servicio local; no sustituye Google ni autoriza la wallet. Elige una contraseña de al menos 8 caracteres. El programa la muestra al escribir: hazlo en privado y no compartas capturas.

## 8. Arrancar y conservar tras reinicio

```bash
mkdir -p /var/log/ghost
pm2 start deploy/ecosystem.config.cjs
pm2 save
pm2 startup systemd -u root --hp /root
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 14
```

Si PM2 imprime otro comando de inicio automático, ejecútalo también.

## 9. Conectar Nginx

```bash
cp deploy/nginx-ghost.conf /etc/nginx/sites-available/ghost
ln -sf /etc/nginx/sites-available/ghost /etc/nginx/sites-enabled/ghost
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl enable nginx
systemctl reload nginx
```

No se pide dominio: Nginx acepta la IP del Droplet y el túnel SSH. Un dominio solo hace falta más adelante para tener HTTPS y abrir la consola desde cualquier dispositivo.

## 10. Comprobar disponibilidad y reinicio

```bash
pm2 status
curl -fsS http://127.0.0.1:8787/api/ghost/health
curl -fsS http://127.0.0.1/api/ghost/health
curl -I http://127.0.0.1/
pm2 restart ghost-api ghost-console
curl --retry 10 --retry-connrefused --retry-delay 2 -fsS http://127.0.0.1/api/ghost/health
```

La salud debe devolver ok:true, operatorConfigured:true y trading:false. Esto no prueba Hyperliquid ni el reinicio de Ubuntu. Falta comprobar que puedes entrar por el navegador y que los ajustes guardados sobreviven al reinicio.

## 11. Abrir desde tu teléfono con túnel SSH

```bash
ssh -N -L 8081:127.0.0.1:80 root@167.99.38.30
```

En una segunda sesión de Termux, deja el túnel abierto y visita http://127.0.0.1:8081/hyperliquid. Consulta una dirección pública o conecta una wallet compatible. Hyperliquid puede recibir peticiones desde el navegador. El acceso de Google en tu servidor requiere configurar y verificar el dominio de OAuth; el paso 7 solo protege la API local. No introduzcas contraseñas en http://167.99.38.30 sin HTTPS.

## Actualizar después de cambios en GitHub

```bash
bash /opt/ghost-sweep/deploy/update.sh
```

Dentro del Droplet. Espera a que los cambios aparezcan en GitHub antes de actualizar. Los datos permanecen en engine/data.

## Consultar registros

```bash
pm2 logs ghost-api --lines 100
pm2 logs ghost-console --lines 100
```

Ctrl+C sale del visor de registros. No publiques contraseñas ni claves.

## Recuperar acceso si olvidaste la contraseña

```bash
cd /opt/ghost-sweep/engine
read -r -p "Correo del operador: " OPERATOR_EMAIL
npm run operator -- "$OPERATOR_EMAIL"
unset OPERATOR_EMAIL
pm2 restart ghost-api
```

Esto reemplaza al operador e invalida las sesiones anteriores. Elige una contraseña nueva y vuelve a entrar.

## HTTPS y billeteras

No necesitas dominio para consultar direcciones públicas por el túnel local. Para usar una wallet desde un navegador externo, utiliza HTTPS o el navegador integrado de una wallet compatible; no todas inyectan su proveedor en el navegador del teléfono. Para HTTPS en tu servidor hace falta un dominio apuntando a 167.99.38.30 y un certificado válido. Después cambia COOKIE_SECURE a 1 y reinicia ghost-api. No se inventa un dominio ni se omite la configuración OAuth requerida para Google en el alojamiento independiente.

## GitHub Actions y comprobaciones pendientes

El despliegue automático requiere DEPLOY_ENABLED, DROPLET_HOST y DROPLET_SSH_KEY configurados en GitHub y la llave autorizada en el servidor; no lo actives antes de verificar la instalación manual. Nunca incluyas .env, engine/data ni llaves en GitHub.

Las pruebas locales de la API no equivalen a un despliegue real. Falta verificar servidor, acceso Google en ese dominio, recuperación de datos tras reiniciar Ubuntu y ejecución protegida. No se infiere conexión con Hyperliquid del endpoint de salud local.
