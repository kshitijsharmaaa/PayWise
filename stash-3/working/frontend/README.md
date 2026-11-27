# React + Vite

## PayWise local setup

The frontend sends sign-in requests to the existing Django SimpleJWT endpoint at
`/api/token/` and refreshes access tokens through `/api/token/refresh/`. The
default API base is `http://127.0.0.1:8000/api`; override it with
`VITE_API_BASE_URL` when Django is hosted elsewhere.

Start Django from the `backend` directory after configuring its required local
environment variables:

```powershell
python manage.py runserver
```

Start the frontend in a separate terminal:

```powershell
cd frontend
$env:VITE_API_BASE_URL = 'http://127.0.0.1:8000/api'
npm.cmd run dev
```

JWT access and refresh tokens are held in tab-scoped `sessionStorage` and are
cleared on logout or failed refresh. Browser storage is accessible to JavaScript,
so this does not protect tokens from an XSS vulnerability. The current backend
returns tokens in the response body and does not provide an HttpOnly-cookie
session; this frontend does not change that backend contract. API authorization
must still be enforced by Django.

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.
