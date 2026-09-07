### Your Kitchen Co Version 1 implementation

#### `Sup! :)`
Mobile app (IOS and Android) built with Expo and connected to Supabase auth, rlss

### Install dependencies
```bash
npm install
```

### Run the project

```bash
npx expo start localhost 8082
```

### Access credentials (Supabase Auth)

**User**  
Email: `user@intellectdesign.com`  
Password: `REMOVED`

**Admin**  
Email: `admin@intellectdesign.com`  
Password: `REMOVED/`

## Security notice!!! :(

- You better **NOT** share `.env`.
- `.env` is live and points to production/listed endpoints.
- Keep secrets private and rotate credentials immediately if exposed.

### TypeScript type checking
```bash
npx tsc --noEmit
```

### Expo project check
```bash
npx expo-doctor
```