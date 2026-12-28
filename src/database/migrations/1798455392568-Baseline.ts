import { MigrationInterface, QueryRunner } from 'typeorm';

export class Baseline1798455392568 implements MigrationInterface {
  name = 'Baseline1798455392568';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // A database that `synchronize` built before migrations existed already has all of this.
    if (await queryRunner.hasTable('users')) return;
    await queryRunner.query(
      `CREATE TABLE "refresh_tokens" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "user_id" uuid NOT NULL, "token_hash" character varying NOT NULL, "device_info" character varying, "ip_address" character varying, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "session_id" uuid, "is_revoked" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_7d8bee0204106019488c4c50ffa" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_3ddc983c5f7bcf132fd8732c3f" ON "refresh_tokens"  ("user_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a7838d2ba25be1342091b6695f" ON "refresh_tokens"  ("token_hash") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_3bf308fa93da3966f9e76fcfba" ON "refresh_tokens"  ("session_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_refresh_user_revoked" ON "refresh_tokens"  ("user_id", "is_revoked") `,
    );
    await queryRunner.query(
      `CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "email" character varying(255) NOT NULL, "password_hash" character varying, "providers" text NOT NULL DEFAULT 'email_password', "google_id" character varying, "apple_id" character varying, "email_verified" boolean NOT NULL DEFAULT false, "profile_completed" boolean NOT NULL DEFAULT false, "last_login_at" TIMESTAMP WITH TIME ZONE, "token_version" integer NOT NULL DEFAULT '0', CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_97672ac88f789774dd47f7c8be" ON "users"  ("email") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_cb3a7c59ffdb91d1f5de6717af" ON "users"  ("google_id") WHERE "google_id" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_9a46402991c2049c19838c568d" ON "users"  ("apple_id") WHERE "apple_id" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "profiles" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "user_id" uuid NOT NULL, "name" character varying(100) NOT NULL, "avatar_url" character varying, "country" character varying(10) NOT NULL, "currency" character varying(10) NOT NULL, "is_default" boolean NOT NULL DEFAULT false, "is_lock_enabled" boolean NOT NULL DEFAULT false, "is_biometric_enabled" boolean NOT NULL DEFAULT false, "pin_hash" character varying, "pin_failed_attempts" integer NOT NULL DEFAULT '0', "hidden_category_slugs" text array NOT NULL DEFAULT '{}', "hidden_tag_slugs" text array NOT NULL DEFAULT '{}', "pin_locked_until" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_8e520eb4da7dc01d0e190447c8e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9e432b7df0d182f8d292902d1a" ON "profiles"  ("user_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."accounts_type_enum" AS ENUM('wallet', 'momo', 'bank', 'cash', 'savings', 'credit_card', 'investment')`,
    );
    await queryRunner.query(
      `CREATE TABLE "accounts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "profile_id" uuid NOT NULL, "name" character varying(100) NOT NULL, "type" "public"."accounts_type_enum" NOT NULL, "currency" character varying(10) NOT NULL, "account_number" character varying(100), "institution_name" character varying(100), "is_default" boolean NOT NULL DEFAULT false, "icon" character varying(100), "color" character varying(30), "notes" text, "sync_status" character varying(30) NOT NULL DEFAULT 'synced', "archived_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_5a7a02c20412299d198e097a8fe" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d702676a1cf025265c9ccb3938" ON "accounts"  ("profile_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."categories_type_enum" AS ENUM('fixed', 'optional')`,
    );
    await queryRunner.query(
      `CREATE TABLE "categories" ("slug" character varying(150) NOT NULL, "profile_id" uuid, "name" character varying(100) NOT NULL, "type" "public"."categories_type_enum" NOT NULL DEFAULT 'optional', "purpose" character varying(10) NOT NULL DEFAULT 'expense', "icon" character varying(100), "color" character varying(30), "sync_status" character varying(30) NOT NULL DEFAULT 'synced', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "archived_at" TIMESTAMP WITH TIME ZONE, "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_420d9f679d41281f282f5bc7d09" PRIMARY KEY ("slug"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_85841a886266e3de64aed7d068" ON "categories"  ("profile_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."collections_status_enum" AS ENUM('active', 'closed', 'cancelled')`,
    );
    await queryRunner.query(
      `CREATE TABLE "collections" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "profile_id" uuid NOT NULL, "name" character varying(100) NOT NULL, "description" text, "image" character varying(500), "color" character varying(30), "cover" character varying(20), "status" "public"."collections_status_enum" NOT NULL DEFAULT 'active', "is_focus" boolean NOT NULL DEFAULT false, "focus_until" TIMESTAMP WITH TIME ZONE, "start_date" TIMESTAMP WITH TIME ZONE, "end_date" TIMESTAMP WITH TIME ZONE, "sync_status" character varying(30) NOT NULL DEFAULT 'pending_insert', "archived_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_21c00b1ebbd41ba1354242c5c4e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_3779f412451c8b0933db6250c2" ON "collections"  ("profile_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."funds_type_enum" AS ENUM('personal', 'restricted', 'shared', 'project', 'travel', 'business', 'custom')`,
    );
    await queryRunner.query(
      `CREATE TABLE "funds" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "profile_id" uuid NOT NULL, "name" character varying(100) NOT NULL, "type" "public"."funds_type_enum" NOT NULL DEFAULT 'personal', "icon" character varying(100), "color" character varying(30), "is_default" boolean NOT NULL DEFAULT false, "notes" text, "goal_amount" numeric(15,3), "goal_date" date, "sync_status" character varying(30) NOT NULL DEFAULT 'synced', "archived_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_d785f4bb8f680f3febd40718f68" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_bbca73d8f116c20114de00b246" ON "funds"  ("profile_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "people" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "profile_id" uuid NOT NULL, "name" character varying(100) NOT NULL, "image" character varying(500), "relationship" character varying(50), "phone" character varying(30), "notes" text, "sync_status" character varying(30) NOT NULL DEFAULT 'pending_insert', "archived_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_aa866e71353ee94c6cc51059c5b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d8687b4800019064a085d0a473" ON "people"  ("profile_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."places_type_enum" AS ENUM('home', 'work', 'travel', 'custom')`,
    );
    await queryRunner.query(
      `CREATE TABLE "places" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "profile_id" uuid NOT NULL, "name" character varying(100) NOT NULL, "type" "public"."places_type_enum" DEFAULT 'custom', "description" text, "image" character varying(500), "color" character varying(30), "sync_status" character varying(30) NOT NULL DEFAULT 'pending_insert', "archived_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_1afab86e226b4c3bc9a74465c12" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_eb2ad83b5ec38f1a82b8e22c97" ON "places"  ("profile_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "tags" ("slug" character varying(150) NOT NULL, "profile_id" uuid, "name" character varying(100) NOT NULL, "color" character varying(30), "sync_status" character varying(30) NOT NULL DEFAULT 'synced', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "archived_at" TIMESTAMP WITH TIME ZONE, "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_b3aa10c29ea4e61a830362bd25a" PRIMARY KEY ("slug"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8088f116d45d61f362abbd29e8" ON "tags"  ("profile_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "transaction_split_sources" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "transaction_id" uuid NOT NULL, "account_id" uuid NOT NULL, "amount" numeric(15,3) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_a14fa0bd14c58c9554860e6c09f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2621e16ce8c855349370537b0d" ON "transaction_split_sources"  ("transaction_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_aee9ecd35361aa822da0062177" ON "transaction_split_sources"  ("account_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."transactions_type_enum" AS ENUM('expense', 'income', 'transfer', 'debt', 'gift', 'contribution', 'adjustment', 'write_off')`,
    );
    await queryRunner.query(
      `CREATE TABLE "transactions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "profile_id" uuid NOT NULL, "type" "public"."transactions_type_enum" NOT NULL, "amount" numeric(15,3) NOT NULL, "currency" character varying(10) NOT NULL, "date" TIMESTAMP WITH TIME ZONE NOT NULL, "description" text, "account_id" uuid NOT NULL, "fund_id" uuid, "collection_id" uuid, "template_id" uuid, "place_id" uuid, "category_slug" character varying(150), "reverses_transaction_id" uuid, "is_reversed" boolean NOT NULL DEFAULT false, "linked_transaction_id" uuid, "sync_status" character varying(30) NOT NULL DEFAULT 'synced', "archived_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_a219afd8dd77ed80f5a862f1db9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8d4acdd23e86b0797ba099dd81" ON "transactions"  ("profile_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_49c0d6e8ba4bfb5582000d851f" ON "transactions"  ("account_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_5d5caaa3ab51a790c1404a0d77" ON "transactions"  ("fund_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1b07649fa2e7c72ba3761b77b4" ON "transactions"  ("collection_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9e9f022f81a7597b938285ef27" ON "transactions"  ("template_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2893577ea27480ad28461ca09f" ON "transactions"  ("place_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1dcefa1d68bf1579c2d33bacfb" ON "transactions"  ("category_slug") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_de51b51eea51f759c29f557ff2" ON "transactions"  ("reverses_transaction_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "attachments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "transaction_id" uuid NOT NULL, "file_url" character varying(500) NOT NULL, "type" character varying(50), "sync_status" character varying(30) NOT NULL DEFAULT 'synced', CONSTRAINT "PK_5e1f050bcff31e3084a1d662412" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_57d149bdf1200d26c13519d9cc" ON "attachments"  ("transaction_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "category_shares" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "category_slug" character varying(150) NOT NULL, "target_profile_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_6d743fbd88367673550fc80306f" UNIQUE ("category_slug", "target_profile_id"), CONSTRAINT "PK_1673387ba41815be8bd22bafd47" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_82dc2e1dcb4c4cd9f3cc4b4558" ON "category_shares"  ("category_slug") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8e21477cb1c111ae14764d92b1" ON "category_shares"  ("target_profile_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."email_otps_type_enum" AS ENUM('email_verification', 'password_reset', 'account_linking', 'pin_reset')`,
    );
    await queryRunner.query(
      `CREATE TABLE "email_otps" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "email" character varying(255) NOT NULL, "code_hash" character varying NOT NULL, "type" "public"."email_otps_type_enum" NOT NULL DEFAULT 'email_verification', "subject" character varying(64), "attempts_count" integer NOT NULL DEFAULT '0', "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "is_used" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_c66a6bae8086377ae2b0f5b177e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_123baa002ab017ac4f1e224775" ON "email_otps"  ("email") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_otp_email_type_active" ON "email_otps"  ("email", "type", "is_used") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."shared_funds_status_enum" AS ENUM('draft', 'open', 'closed', 'cancelled')`,
    );
    await queryRunner.query(
      `CREATE TABLE "shared_funds" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "creator_profile_id" uuid NOT NULL, "fund_id" uuid, "default_account_id" uuid, "name" character varying(100) NOT NULL, "description" text, "icon" character varying(100), "color" character varying(30), "target_amount" numeric(15,3), "is_refundable" boolean NOT NULL DEFAULT true, "allow_withdrawals" boolean NOT NULL DEFAULT true, "status" "public"."shared_funds_status_enum" NOT NULL DEFAULT 'draft', "sync_status" character varying(30) NOT NULL DEFAULT 'synced', "archived_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_39226e7fc769ca83660b6531621" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ce95b6ac5896998fc6274f9004" ON "shared_funds"  ("creator_profile_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_b445984bff88ae599ba2d512a1" ON "shared_funds"  ("fund_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2caf9102f49b8241fe606aa865" ON "shared_funds"  ("default_account_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."shared_fund_contributions_type_enum" AS ENUM('contribution', 'withdrawal', 'refund')`,
    );
    await queryRunner.query(
      `CREATE TABLE "shared_fund_contributions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "shared_fund_id" uuid NOT NULL, "person_id" uuid, "contributor_profile_id" uuid, "temp_contributor_name" character varying(100), "type" "public"."shared_fund_contributions_type_enum" NOT NULL DEFAULT 'contribution', "account_id" uuid, "refunded_contribution_id" uuid, "amount" numeric(15,3) NOT NULL, "currency" character varying(10) NOT NULL, "note" text, "purpose" character varying(200), "handoff" boolean NOT NULL DEFAULT false, "category_slug" character varying(150), "place_id" uuid, "collection_id" uuid, "sync_status" character varying(30) NOT NULL DEFAULT 'synced', CONSTRAINT "PK_616eea5f80c4824398687a1d9c1" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ca5b278e2336438ce09b4f03be" ON "shared_fund_contributions"  ("shared_fund_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e8734c49a5a866c2a7c8c701f9" ON "shared_fund_contributions"  ("person_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_43195a7702b7869111d07f14db" ON "shared_fund_contributions"  ("contributor_profile_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_20db41f1f06308f04e812f3936" ON "shared_fund_contributions"  ("account_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_53e05b161fa50b98beca0669a5" ON "shared_fund_contributions"  ("refunded_contribution_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "tag_shares" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tag_slug" character varying(150) NOT NULL, "target_profile_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_b8f75c083353327cd95349bc7ed" UNIQUE ("tag_slug", "target_profile_id"), CONSTRAINT "PK_941c637af524392e7f5611c3a99" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_505659e55a7684b4104b995694" ON "tag_shares"  ("tag_slug") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2ef9db8eadc320cc602f5c38e2" ON "tag_shares"  ("target_profile_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."templates_type_enum" AS ENUM('expense', 'income', 'transfer', 'debt', 'gift', 'contribution', 'adjustment', 'write_off')`,
    );
    await queryRunner.query(
      `CREATE TABLE "templates" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "profile_id" uuid NOT NULL, "name" character varying(150) NOT NULL, "type" "public"."templates_type_enum" NOT NULL DEFAULT 'expense', "amount" numeric(15,3), "currency" character varying(10), "account_id" uuid, "fund_id" uuid, "collection_id" uuid, "place_id" uuid, "category_slug" character varying(150), "description" text, "to_account_id" uuid, "person_id" uuid, "received" boolean NOT NULL DEFAULT false, "favorite" boolean NOT NULL DEFAULT false, "collection_policy" character varying(10) NOT NULL DEFAULT 'focus', "tag_slugs" text, "sync_status" character varying(30) NOT NULL DEFAULT 'synced', "archived_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_515948649ce0bbbe391de702ae5" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ab0faf3f0a4e3c3527668835b6" ON "templates"  ("profile_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_444e01e8e550ba2eccbcbbf4e0" ON "templates"  ("account_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c937f4098e5048f129bb4e47e0" ON "templates"  ("fund_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a857448ec76682fae5227ea1be" ON "templates"  ("collection_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_caf03e21173fc9c7e68ea0338a" ON "templates"  ("place_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f2b995b852c68c8595d7e7cf81" ON "templates"  ("category_slug") `,
    );
    await queryRunner.query(
      `CREATE TABLE "transaction_people" ("transaction_id" uuid NOT NULL, "person_id" uuid NOT NULL, CONSTRAINT "PK_7dd30a204b9d587f63f2972122a" PRIMARY KEY ("transaction_id", "person_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c56f9aac989d0b6f6a5d588610" ON "transaction_people"  ("transaction_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c802ed5077e7c040bc32585ba0" ON "transaction_people"  ("person_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "transaction_tags" ("transaction_id" uuid NOT NULL, "tag_slug" character varying(150) NOT NULL, CONSTRAINT "PK_121db2160c0d11056051d7a0e33" PRIMARY KEY ("transaction_id", "tag_slug"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_6a8b1add6b564b10240a9b930b" ON "transaction_tags"  ("transaction_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_36249323a3603971c7cbac4ab2" ON "transaction_tags"  ("tag_slug") `,
    );
    await queryRunner.query(
      `CREATE TABLE "shared_fund_contribution_tags" ("contribution_id" uuid NOT NULL, "tag_slug" character varying(150) NOT NULL, CONSTRAINT "PK_7f3d41da67b90862ff849ce6695" PRIMARY KEY ("contribution_id", "tag_slug"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e71e71e1def4283ec639afe379" ON "shared_fund_contribution_tags"  ("contribution_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d71daf562d5845ef5b10ab58df" ON "shared_fund_contribution_tags"  ("tag_slug") `,
    );
    await queryRunner.query(
      `ALTER TABLE "refresh_tokens" ADD CONSTRAINT "FK_3ddc983c5f7bcf132fd8732c3f4" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "profiles" ADD CONSTRAINT "FK_9e432b7df0d182f8d292902d1a2" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "accounts" ADD CONSTRAINT "FK_d702676a1cf025265c9ccb39387" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "categories" ADD CONSTRAINT "FK_85841a886266e3de64aed7d0682" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "collections" ADD CONSTRAINT "FK_3779f412451c8b0933db6250c27" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "funds" ADD CONSTRAINT "FK_bbca73d8f116c20114de00b2461" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "people" ADD CONSTRAINT "FK_d8687b4800019064a085d0a473d" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "places" ADD CONSTRAINT "FK_eb2ad83b5ec38f1a82b8e22c972" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tags" ADD CONSTRAINT "FK_8088f116d45d61f362abbd29e8d" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "transaction_split_sources" ADD CONSTRAINT "FK_2621e16ce8c855349370537b0d5" FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "transaction_split_sources" ADD CONSTRAINT "FK_aee9ecd35361aa822da0062177a" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "transactions" ADD CONSTRAINT "FK_8d4acdd23e86b0797ba099dd818" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "transactions" ADD CONSTRAINT "FK_49c0d6e8ba4bfb5582000d851f0" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "transactions" ADD CONSTRAINT "FK_5d5caaa3ab51a790c1404a0d77e" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "transactions" ADD CONSTRAINT "FK_1b07649fa2e7c72ba3761b77b4f" FOREIGN KEY ("collection_id") REFERENCES "collections"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "transactions" ADD CONSTRAINT "FK_2893577ea27480ad28461ca09f8" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "transactions" ADD CONSTRAINT "FK_1dcefa1d68bf1579c2d33bacfbb" FOREIGN KEY ("category_slug") REFERENCES "categories"("slug") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "transactions" ADD CONSTRAINT "FK_de51b51eea51f759c29f557ff22" FOREIGN KEY ("reverses_transaction_id") REFERENCES "transactions"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "attachments" ADD CONSTRAINT "FK_57d149bdf1200d26c13519d9ccf" FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "category_shares" ADD CONSTRAINT "FK_82dc2e1dcb4c4cd9f3cc4b45582" FOREIGN KEY ("category_slug") REFERENCES "categories"("slug") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "category_shares" ADD CONSTRAINT "FK_8e21477cb1c111ae14764d92b11" FOREIGN KEY ("target_profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_funds" ADD CONSTRAINT "FK_ce95b6ac5896998fc6274f9004d" FOREIGN KEY ("creator_profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_funds" ADD CONSTRAINT "FK_b445984bff88ae599ba2d512a11" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_funds" ADD CONSTRAINT "FK_2caf9102f49b8241fe606aa8656" FOREIGN KEY ("default_account_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_fund_contributions" ADD CONSTRAINT "FK_ca5b278e2336438ce09b4f03be7" FOREIGN KEY ("shared_fund_id") REFERENCES "shared_funds"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_fund_contributions" ADD CONSTRAINT "FK_e8734c49a5a866c2a7c8c701f94" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_fund_contributions" ADD CONSTRAINT "FK_43195a7702b7869111d07f14db4" FOREIGN KEY ("contributor_profile_id") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_fund_contributions" ADD CONSTRAINT "FK_20db41f1f06308f04e812f3936a" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_fund_contributions" ADD CONSTRAINT "FK_321019bf48e3430038b06366fb5" FOREIGN KEY ("category_slug") REFERENCES "categories"("slug") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_fund_contributions" ADD CONSTRAINT "FK_951772f33ab9d4179d125407e2c" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_fund_contributions" ADD CONSTRAINT "FK_9caec79cd3566b4979dad4ad415" FOREIGN KEY ("collection_id") REFERENCES "collections"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tag_shares" ADD CONSTRAINT "FK_505659e55a7684b4104b995694b" FOREIGN KEY ("tag_slug") REFERENCES "tags"("slug") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tag_shares" ADD CONSTRAINT "FK_2ef9db8eadc320cc602f5c38e28" FOREIGN KEY ("target_profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "templates" ADD CONSTRAINT "FK_ab0faf3f0a4e3c3527668835b63" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "templates" ADD CONSTRAINT "FK_444e01e8e550ba2eccbcbbf4e07" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "templates" ADD CONSTRAINT "FK_c937f4098e5048f129bb4e47e00" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "templates" ADD CONSTRAINT "FK_a857448ec76682fae5227ea1be0" FOREIGN KEY ("collection_id") REFERENCES "collections"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "templates" ADD CONSTRAINT "FK_caf03e21173fc9c7e68ea0338a9" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "templates" ADD CONSTRAINT "FK_f2b995b852c68c8595d7e7cf819" FOREIGN KEY ("category_slug") REFERENCES "categories"("slug") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "templates" ADD CONSTRAINT "FK_a05ebe85a3d2478815218a55f26" FOREIGN KEY ("to_account_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "templates" ADD CONSTRAINT "FK_f2eba6a220b0daa38940d74b27e" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "transaction_people" ADD CONSTRAINT "FK_c56f9aac989d0b6f6a5d588610d" FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "transaction_people" ADD CONSTRAINT "FK_c802ed5077e7c040bc32585ba00" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "transaction_tags" ADD CONSTRAINT "FK_6a8b1add6b564b10240a9b930bc" FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "transaction_tags" ADD CONSTRAINT "FK_36249323a3603971c7cbac4ab26" FOREIGN KEY ("tag_slug") REFERENCES "tags"("slug") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_fund_contribution_tags" ADD CONSTRAINT "FK_e71e71e1def4283ec639afe379d" FOREIGN KEY ("contribution_id") REFERENCES "shared_fund_contributions"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_fund_contribution_tags" ADD CONSTRAINT "FK_d71daf562d5845ef5b10ab58df8" FOREIGN KEY ("tag_slug") REFERENCES "tags"("slug") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "shared_fund_contribution_tags" DROP CONSTRAINT "FK_d71daf562d5845ef5b10ab58df8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_fund_contribution_tags" DROP CONSTRAINT "FK_e71e71e1def4283ec639afe379d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transaction_tags" DROP CONSTRAINT "FK_36249323a3603971c7cbac4ab26"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transaction_tags" DROP CONSTRAINT "FK_6a8b1add6b564b10240a9b930bc"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transaction_people" DROP CONSTRAINT "FK_c802ed5077e7c040bc32585ba00"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transaction_people" DROP CONSTRAINT "FK_c56f9aac989d0b6f6a5d588610d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "templates" DROP CONSTRAINT "FK_f2eba6a220b0daa38940d74b27e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "templates" DROP CONSTRAINT "FK_a05ebe85a3d2478815218a55f26"`,
    );
    await queryRunner.query(
      `ALTER TABLE "templates" DROP CONSTRAINT "FK_f2b995b852c68c8595d7e7cf819"`,
    );
    await queryRunner.query(
      `ALTER TABLE "templates" DROP CONSTRAINT "FK_caf03e21173fc9c7e68ea0338a9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "templates" DROP CONSTRAINT "FK_a857448ec76682fae5227ea1be0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "templates" DROP CONSTRAINT "FK_c937f4098e5048f129bb4e47e00"`,
    );
    await queryRunner.query(
      `ALTER TABLE "templates" DROP CONSTRAINT "FK_444e01e8e550ba2eccbcbbf4e07"`,
    );
    await queryRunner.query(
      `ALTER TABLE "templates" DROP CONSTRAINT "FK_ab0faf3f0a4e3c3527668835b63"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tag_shares" DROP CONSTRAINT "FK_2ef9db8eadc320cc602f5c38e28"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tag_shares" DROP CONSTRAINT "FK_505659e55a7684b4104b995694b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_fund_contributions" DROP CONSTRAINT "FK_9caec79cd3566b4979dad4ad415"`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_fund_contributions" DROP CONSTRAINT "FK_951772f33ab9d4179d125407e2c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_fund_contributions" DROP CONSTRAINT "FK_321019bf48e3430038b06366fb5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_fund_contributions" DROP CONSTRAINT "FK_20db41f1f06308f04e812f3936a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_fund_contributions" DROP CONSTRAINT "FK_43195a7702b7869111d07f14db4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_fund_contributions" DROP CONSTRAINT "FK_e8734c49a5a866c2a7c8c701f94"`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_fund_contributions" DROP CONSTRAINT "FK_ca5b278e2336438ce09b4f03be7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_funds" DROP CONSTRAINT "FK_2caf9102f49b8241fe606aa8656"`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_funds" DROP CONSTRAINT "FK_b445984bff88ae599ba2d512a11"`,
    );
    await queryRunner.query(
      `ALTER TABLE "shared_funds" DROP CONSTRAINT "FK_ce95b6ac5896998fc6274f9004d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "category_shares" DROP CONSTRAINT "FK_8e21477cb1c111ae14764d92b11"`,
    );
    await queryRunner.query(
      `ALTER TABLE "category_shares" DROP CONSTRAINT "FK_82dc2e1dcb4c4cd9f3cc4b45582"`,
    );
    await queryRunner.query(
      `ALTER TABLE "attachments" DROP CONSTRAINT "FK_57d149bdf1200d26c13519d9ccf"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transactions" DROP CONSTRAINT "FK_de51b51eea51f759c29f557ff22"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transactions" DROP CONSTRAINT "FK_1dcefa1d68bf1579c2d33bacfbb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transactions" DROP CONSTRAINT "FK_2893577ea27480ad28461ca09f8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transactions" DROP CONSTRAINT "FK_1b07649fa2e7c72ba3761b77b4f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transactions" DROP CONSTRAINT "FK_5d5caaa3ab51a790c1404a0d77e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transactions" DROP CONSTRAINT "FK_49c0d6e8ba4bfb5582000d851f0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transactions" DROP CONSTRAINT "FK_8d4acdd23e86b0797ba099dd818"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transaction_split_sources" DROP CONSTRAINT "FK_aee9ecd35361aa822da0062177a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transaction_split_sources" DROP CONSTRAINT "FK_2621e16ce8c855349370537b0d5"`,
    );
    await queryRunner.query(`ALTER TABLE "tags" DROP CONSTRAINT "FK_8088f116d45d61f362abbd29e8d"`);
    await queryRunner.query(
      `ALTER TABLE "places" DROP CONSTRAINT "FK_eb2ad83b5ec38f1a82b8e22c972"`,
    );
    await queryRunner.query(
      `ALTER TABLE "people" DROP CONSTRAINT "FK_d8687b4800019064a085d0a473d"`,
    );
    await queryRunner.query(`ALTER TABLE "funds" DROP CONSTRAINT "FK_bbca73d8f116c20114de00b2461"`);
    await queryRunner.query(
      `ALTER TABLE "collections" DROP CONSTRAINT "FK_3779f412451c8b0933db6250c27"`,
    );
    await queryRunner.query(
      `ALTER TABLE "categories" DROP CONSTRAINT "FK_85841a886266e3de64aed7d0682"`,
    );
    await queryRunner.query(
      `ALTER TABLE "accounts" DROP CONSTRAINT "FK_d702676a1cf025265c9ccb39387"`,
    );
    await queryRunner.query(
      `ALTER TABLE "profiles" DROP CONSTRAINT "FK_9e432b7df0d182f8d292902d1a2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "refresh_tokens" DROP CONSTRAINT "FK_3ddc983c5f7bcf132fd8732c3f4"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_d71daf562d5845ef5b10ab58df"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e71e71e1def4283ec639afe379"`);
    await queryRunner.query(`DROP TABLE "shared_fund_contribution_tags"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_36249323a3603971c7cbac4ab2"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_6a8b1add6b564b10240a9b930b"`);
    await queryRunner.query(`DROP TABLE "transaction_tags"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_c802ed5077e7c040bc32585ba0"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_c56f9aac989d0b6f6a5d588610"`);
    await queryRunner.query(`DROP TABLE "transaction_people"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_f2b995b852c68c8595d7e7cf81"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_caf03e21173fc9c7e68ea0338a"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a857448ec76682fae5227ea1be"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_c937f4098e5048f129bb4e47e0"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_444e01e8e550ba2eccbcbbf4e0"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ab0faf3f0a4e3c3527668835b6"`);
    await queryRunner.query(`DROP TABLE "templates"`);
    await queryRunner.query(`DROP TYPE "public"."templates_type_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_2ef9db8eadc320cc602f5c38e2"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_505659e55a7684b4104b995694"`);
    await queryRunner.query(`DROP TABLE "tag_shares"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_53e05b161fa50b98beca0669a5"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_20db41f1f06308f04e812f3936"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_43195a7702b7869111d07f14db"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e8734c49a5a866c2a7c8c701f9"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ca5b278e2336438ce09b4f03be"`);
    await queryRunner.query(`DROP TABLE "shared_fund_contributions"`);
    await queryRunner.query(`DROP TYPE "public"."shared_fund_contributions_type_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_2caf9102f49b8241fe606aa865"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_b445984bff88ae599ba2d512a1"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ce95b6ac5896998fc6274f9004"`);
    await queryRunner.query(`DROP TABLE "shared_funds"`);
    await queryRunner.query(`DROP TYPE "public"."shared_funds_status_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_otp_email_type_active"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_123baa002ab017ac4f1e224775"`);
    await queryRunner.query(`DROP TABLE "email_otps"`);
    await queryRunner.query(`DROP TYPE "public"."email_otps_type_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8e21477cb1c111ae14764d92b1"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_82dc2e1dcb4c4cd9f3cc4b4558"`);
    await queryRunner.query(`DROP TABLE "category_shares"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_57d149bdf1200d26c13519d9cc"`);
    await queryRunner.query(`DROP TABLE "attachments"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_de51b51eea51f759c29f557ff2"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_1dcefa1d68bf1579c2d33bacfb"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_2893577ea27480ad28461ca09f"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_9e9f022f81a7597b938285ef27"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_1b07649fa2e7c72ba3761b77b4"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_5d5caaa3ab51a790c1404a0d77"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_49c0d6e8ba4bfb5582000d851f"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8d4acdd23e86b0797ba099dd81"`);
    await queryRunner.query(`DROP TABLE "transactions"`);
    await queryRunner.query(`DROP TYPE "public"."transactions_type_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_aee9ecd35361aa822da0062177"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_2621e16ce8c855349370537b0d"`);
    await queryRunner.query(`DROP TABLE "transaction_split_sources"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8088f116d45d61f362abbd29e8"`);
    await queryRunner.query(`DROP TABLE "tags"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_eb2ad83b5ec38f1a82b8e22c97"`);
    await queryRunner.query(`DROP TABLE "places"`);
    await queryRunner.query(`DROP TYPE "public"."places_type_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d8687b4800019064a085d0a473"`);
    await queryRunner.query(`DROP TABLE "people"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_bbca73d8f116c20114de00b246"`);
    await queryRunner.query(`DROP TABLE "funds"`);
    await queryRunner.query(`DROP TYPE "public"."funds_type_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_3779f412451c8b0933db6250c2"`);
    await queryRunner.query(`DROP TABLE "collections"`);
    await queryRunner.query(`DROP TYPE "public"."collections_status_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_85841a886266e3de64aed7d068"`);
    await queryRunner.query(`DROP TABLE "categories"`);
    await queryRunner.query(`DROP TYPE "public"."categories_type_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d702676a1cf025265c9ccb3938"`);
    await queryRunner.query(`DROP TABLE "accounts"`);
    await queryRunner.query(`DROP TYPE "public"."accounts_type_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_9e432b7df0d182f8d292902d1a"`);
    await queryRunner.query(`DROP TABLE "profiles"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_9a46402991c2049c19838c568d"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_cb3a7c59ffdb91d1f5de6717af"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_97672ac88f789774dd47f7c8be"`);
    await queryRunner.query(`DROP TABLE "users"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_refresh_user_revoked"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_3bf308fa93da3966f9e76fcfba"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a7838d2ba25be1342091b6695f"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_3ddc983c5f7bcf132fd8732c3f"`);
    await queryRunner.query(`DROP TABLE "refresh_tokens"`);
  }
}
