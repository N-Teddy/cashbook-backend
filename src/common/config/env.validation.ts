import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
  PORT: Joi.number().default(3000),
  GLOBAL_PREFIX: Joi.string().default('api/v1'),
  // Reverse proxies in front of the API: without it every caller shares one address and one limit.
  TRUST_PROXY: Joi.number().integer().min(0).default(0),

  DB_HOST: Joi.string().default('localhost'),
  DB_PORT: Joi.number().default(5432),
  DB_USERNAME: Joi.string().default('postgres'),
  DB_PASSWORD: Joi.string().required(),
  DB_DATABASE: Joi.string().default('cashbook_db'),
  DB_LOGGING: Joi.boolean().default(false),

  SWAGGER_PREFIX: Joi.string().default('docs/swagger'),
  SWAGGER_USER: Joi.string().default('admin'),
  SWAGGER_PASSWORD: Joi.string().required(),

  JWT_SECRET: Joi.string().min(16).required(),
  JWT_EXPIRATION: Joi.string().default('15m'),
  JWT_REFRESH_SECRET: Joi.string().min(16).required(),
  JWT_REFRESH_EXPIRATION: Joi.string().default('30d'),

  GOOGLE_CLIENT_ID: Joi.string().allow('').optional(),
  GOOGLE_CLIENT_ID_WEB: Joi.string().allow('').optional(),
  GOOGLE_CLIENT_ID_ANDROID: Joi.string().allow('').optional(),
  GOOGLE_CLIENT_ID_IOS: Joi.string().allow('').optional(),
  GOOGLE_CLIENT_SECRET: Joi.string().allow('').optional(),

  CORS_ORIGINS: Joi.string().allow('').optional(),

  SMTP_HOST: Joi.string().default('localhost'),
  SMTP_PORT: Joi.number().default(1025),
  SMTP_SECURE: Joi.boolean().default(false),
  SMTP_USER: Joi.string().allow('').optional(),
  SMTP_PASS: Joi.string().allow('').optional(),
  SMTP_FROM: Joi.string().default('Cashbook <no-reply@cashbook.local>'),
  SUPPORT_EMAIL: Joi.string().email().allow('').optional(),

  SALT_ROUNDS_PASSWORD: Joi.number().default(12),
  SALT_ROUNDS_OTP: Joi.number().default(10),
  SALT_ROUNDS_PIN: Joi.number().default(10),

  CLOUDINARY_CLOUD_NAME: Joi.string().allow('').optional(),
  CLOUDINARY_API_KEY: Joi.string().allow('').optional(),
  CLOUDINARY_API_SECRET: Joi.string().allow('').optional(),
});
