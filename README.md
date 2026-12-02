# Brillo ITO

Tienda de joyería construida para practicar el flujo completo de una aplicación web: Angular en el cliente, Express como API REST, JWT para autenticación y MySQL para persistencia.

## Funciones

- Catálogo con búsqueda y filtros por cadenas, pulseras, anillos, relojes, aretes y dijes.
- Imágenes remotas de joyería servidas desde Unsplash mediante el campo `imageUrl` de la API.
- Registro e inicio de sesión con validación de correo y contraseña segura.
- Dos roles: `CLIENT` compra desde su bolsa; `ADMIN` administra inventario.
- Bolsa de compra persistente en el navegador y orden transaccional que descuenta existencias.
- Endpoints de inventario, productos, autenticación, compras y resumen administrativo de ventas.

## Estructura

```text
JoyeriaITO/
  frontend/                 # Angular 20
  backend/src/server.js     # API REST Express
  database/schema.sql       # Esquema, datos y cuentas iniciales
```

## Preparar MySQL

1. Inicia MySQL desde Wamp.
2. Abre phpMyAdmin e importa [schema.sql](database/schema.sql). El script crea la base `joyeria_ito`, sus tablas y productos iniciales.
3. En `backend`, duplica `.env.example` con el nombre `.env`. Ajusta usuario o contraseña de MySQL si tu Wamp no usa `root` sin contraseña.
4. Si ya habías importado la primera versión, importa también `database/upgrade_v2.sql` dentro de la base `joyeria`; agrega teléfono y tokens de recuperación.
5. Importa `database/upgrade_v3_payments_catalog.sql` dentro de la misma base. Agrega el estado del pago y más joyas al catálogo.

## Ejecutar localmente

En una terminal:

```powershell
cd C:\wamp64\www\repaso-php\JoyeriaITO\backend
npm install
Copy-Item .env.example .env
npm run dev
```

En otra terminal:

```powershell
cd C:\wamp64\www\repaso-php\JoyeriaITO\frontend
npm start
```

Abre `http://localhost:4200`. La API queda en `http://localhost:3000/api`.

## Servicios externos

- **Correo:** configura `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` y `MAIL_FROM` en `backend/.env`. Para Gmail usa una contraseña de aplicación, no tu contraseña personal.
- **Tarjeta:** crea una cuenta de Stripe, copia una clave de prueba `sk_test_...` a `STRIPE_SECRET_KEY` y usa Stripe Checkout. La tarjeta se captura en Stripe, no en esta aplicación.
- **Imágenes:** agrega una Access Key de Unsplash en `UNSPLASH_ACCESS_KEY`. El inventario puede buscar y elegir imágenes desde la API.

## Cuentas iniciales

| Rol | Correo | Contraseña |
| --- | --- | --- |
| Administrador | `admin@brilloito.com` | `Admin123!` |
| Cliente | `cliente@brilloito.com` | `Cliente123!` |

## Endpoints importantes

| Método | URL | Uso |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Crear cuenta cliente |
| `POST` | `/api/auth/login` | Obtener JWT y usuario |
| `GET` | `/api/categories` | Cargar categorías |
| `GET` | `/api/products?search=&category=` | Catálogo filtrable |
| `POST` | `/api/orders` | Confirmar compra con Bearer Token |
| `GET` | `/api/admin/dashboard` | Inventario y ventas, solo admin |
| `POST/PUT/DELETE` | `/api/admin/products` | Administración de productos |

Las rutas protegidas requieren el encabezado `Authorization: Bearer <token>`. Angular agrega ese token automáticamente desde el interceptor en `frontend/src/app/services/auth.interceptor.ts`.
