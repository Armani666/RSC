# Suerte Clara · Fase 1

Plataforma SaaS de rifas digitales con alcance inicial en México. El [documento de arquitectura](docs/arquitectura.md) cubre los 18 apartados solicitados, la matriz antifraude y el plan de cuatro fases.

La Fase 1 entrega el portal, historial, perfiles, selector y apartados persistentes, verificador por folio o enlace QR y un worker de expiración. Los datos de demostración simulan ventas y resultados. Incluyen una rifa de mil millones de números y dos boletos firmados, uno válido y otro revocado. Los apartados nuevos quedan pendientes de pago. Carga de comprobantes, aprobación, emisión tras pago, autenticación y paneles privados corresponden a las siguientes fases.

## Requisitos

Node.js 22.12 o posterior, npm y PostgreSQL 16. Docker Compose es opcional si ya tienes PostgreSQL. Prisma 7 usa el adaptador PostgreSQL en Node.js. El lockfile fija una versión corregida de Effect para la herramienta de migraciones. Tailwind CSS se procesa durante la compilación.

## Iniciar la demo

El primer bloque privado incluye el panel del organizador en `/organizador` y el acceso en `/organizador/login`. El seed crea una cuenta local `organizador@club-bajio.demo` con contraseña `SuerteClaraDemo2026!`. Para cambiarla, define `DEMO_ORGANIZER_EMAIL` y `DEMO_ORGANIZER_PASSWORD` antes de ejecutar `npm run db:seed`. La sesión se guarda en una cookie HttpOnly y la organización se obtiene de la membresía activa del usuario.

Necesitas Node.js 22.12 o posterior y Docker con Compose en ejecución. En la carpeta descomprimida, ejecuta:

```sh
node scripts/demo.mjs
```

Abre `http://localhost:3000`. El comando genera claves locales, instala dependencias, prepara PostgreSQL y carga las rifas ficticias. La base de esta demo escucha en el puerto 55432. Si el puerto de la web está ocupado, usa `node scripts/demo.mjs --port 3001` y abre el puerto elegido.

Pulsa Ctrl+C para detener la aplicación. Para detener también la base y conservar los datos, ejecuta `docker compose -p suerte-clara-demo stop postgres` desde la misma carpeta.

## Ejecutar localmente con configuración manual

Copia `.env.example` como `.env`. Genera tres secretos distintos con `openssl rand -hex 32` y completa `ACCESS_KEYS`, `TICKET_KEYS` y `RATE_LIMIT_KEY`. Los dos primeros admiten un mapa JSON por versión, por ejemplo `ACCESS_KEYS='{"v1":"<clave hexadecimal de 64 caracteres>"}'`. Ajusta `PUBLIC_ORIGIN=http://localhost:3000` para habilitar la visualización del QR.

```sh
docker compose up -d --wait postgres
npm ci
npm run db:migrate
npm run db:seed
npm run dev
```

Abre `http://localhost:3000`. En otra terminal, ejecuta `npm run worker` para habilitar el lote de expiración de apartados y la limpieza de contadores. El selector y la transacción de apartado también reconocen números vencidos durante una demora del worker.

Para ejecutar la compilación local, usa `npm run build` y luego `npm start`. El catálogo de demostración usa fechas relativas a la primera carga y se conserva entre reinicios.

## Variables

| Variable | Uso |
| --- | --- |
| `DATABASE_URL` | Conexión PostgreSQL del servidor y las migraciones. El ejemplo usa el usuario local de Compose |
| `ACCESS_KEYS`, `ACCESS_KEY_ID` | HMAC para capacidades de apartado. Conserva versiones antiguas para validar reintentos |
| `TICKET_KEYS`, `TICKET_KEY_ID` | HMAC del boleto y referencias QR. Conserva las versiones en uso |
| `RATE_LIMIT_KEY` | HMAC independiente para huellas de intención y claves de límites. Rotarla reinicia la comparación idempotente de las reservas existentes |
| `TRUSTED_CLIENT_IP_HEADER` | Opcional. Cabecera con una IP que el proxy de confianza sustituye. Vacía, los límites operan por cuota compartida |
| `PUBLIC_ORIGIN` | Opcional. Origen permitido que se usa para construir el enlace absoluto del QR |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | TelÃ©fono de prueba para el botÃ³n de soporte, con cÃ³digo de paÃ­s y solo dÃ­gitos. SustitÃºyelo por el nÃºmero de atenciÃ³n antes de publicar |
| `NEXT_PUBLIC_INSTAGRAM_URL`, `NEXT_PUBLIC_FACEBOOK_URL` | Perfiles oficiales opcionales que aparecen en el pie de pÃ¡gina |
| `TEST_DATABASE_URL` | PostgreSQL de pruebas separado, con un nombre de base terminado en `_test` |

## Pruebas

Crea la base de pruebas una vez y apunta `TEST_DATABASE_URL` a ella. Las pruebas crean datos desechables en esa base y preservan la auditoría.

```sh
docker compose exec postgres createdb -U suerte_local suerte_clara_test
DATABASE_URL='postgresql://suerte_local:suerte_local@localhost:5432/suerte_clara_test?schema=public' npm run db:migrate
npm run lint
npm run typecheck
npm test
npm run build
```

Folio válido de demostración `SC-5C10A047E0B0139A0027`. Folio revocado `SC-5C10A047E0B0139A0036`. Para probar un apartado, elige un número disponible y usa un nombre y teléfono ficticios. Guarda el enlace del apartado para comprobar la vigencia y el folio para consultar el estado público.

## Administrar el sitio

Inicia sesión en `/organizador/login`. En el panel privado, **Mis rifas** permite cambiar fotos, textos, precios, rangos y horarios; **Crear rifa** abre el formulario de publicación; **Pagos por revisar** muestra los apartados para comparar el depósito y confirmar la emisión de boletos. Las imágenes pueden subirse desde el dispositivo (JPG, PNG o WebP de hasta 2 MB) o vincularse con una URL HTTPS. Las subidas locales se guardan en `public/uploads`.

## Seguridad de esta fase

El servidor aplica validación estricta, cálculo de precio y cupo desde PostgreSQL, bloqueo por rifa, ocupación única parcial, idempotencia, límites de solicitudes y auditoría append-only. Las claves foráneas compuestas protegen las relaciones entre tenants. Las vistas públicas usan proyecciones explícitas. El verificador omite datos personales y consulta firma, pago y estado actual. Las capturas del QR conservan el mismo resultado de revocación al consultarse.

La Fase 2 debe completar RLS y RBAC, control de sesión y MFA antes de habilitar operación privada. La Fase 1 usa la normalización del teléfono para el cupo, con identidad sin autenticar, y locks por rifa que serializan escrituras. El próximo aumento de carga requiere medir esa contención. Las claves de demostración viven en variables del servidor y pueden rotarse por versión. El plan de producción contempla un gestor de claves y un rol de BD separado para migraciones y auditoría.
