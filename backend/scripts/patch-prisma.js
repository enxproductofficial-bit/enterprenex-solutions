const fs = require('fs');
const path = require('path');

// Create a template .env only if missing (never overwrite existing local secrets or commit credentials)
try {
  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) {
    const envTemplate = `DATABASE_URL="postgresql://USER:PASSWORD@HOST/DB?sslmode=require"
JWT_SECRET="REPLACE_WITH_CRYPTO_RANDOM_HEX_SECRET"
NODE_ENV="development"
PORT=5000
SMTP_HOST="smtp.gmail.com"
SMTP_PORT=587
SMTP_USER="enxproductofficial@gmail.com"
SMTP_PASS="REPLACE_WITH_SMTP_APP_PASSWORD"
ADMIN_RECOVERY_EMAIL="enxproductofficial@gmail.com"
`;
    fs.writeFileSync(envPath, envTemplate, 'utf8');
    console.log('Created template backend/.env (configure your real credentials locally).');
  }
} catch {
  // Non-blocking environment bootstrap check
}
