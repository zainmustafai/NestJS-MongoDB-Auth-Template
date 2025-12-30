# Scripts

Utility scripts for development and maintenance.

## fresh-start.ts

Resets the database and optionally seeds initial data.

### Usage

```bash
# Basic reset (drop all collections)
bun run scripts/fresh-start.ts

# Reset + seed admin user
bun run scripts/fresh-start.ts --seed

# Drop entire database (not just collections)
bun run scripts/fresh-start.ts --drop-db

# Skip confirmation prompt
bun run scripts/fresh-start.ts --force --seed

# Combine flags
bun run scripts/fresh-start.ts -d -s -f
```

### Flags

| Flag | Short | Description |
|------|-------|-------------|
| `--seed` | `-s` | Create default admin user after reset |
| `--drop-db` | `-d` | Drop entire database instead of just collections |
| `--force` | `-f` | Skip confirmation prompt |

### Default Admin (with --seed)

```
Email:    admin@example.com
Password: Admin@123456
Role:     super_admin
```

### What It Does

1. **Drops Collections** (or entire database with `--drop-db`)
   - audit_logs
   - login_attempts
   - refresh_tokens
   - auth_tokens
   - sessions
   - user_devices
   - oauth_accounts
   - users

2. **Recreates Indexes**
   - All necessary indexes for performance
   - TTL indexes for automatic cleanup

3. **Seeds Admin** (with `--seed`)
   - Creates super_admin user
   - Password pre-hashed with Argon2
   - Email marked as verified

### Safety

- ⚠️ **Cannot run in production** (`NODE_ENV=production`)
- Requires confirmation unless `--force` is used
- Masks password in connection string logs

### Add to package.json

```json
{
  "scripts": {
    "fresh-start": "bun run scripts/fresh-start.ts",
    "fresh-start:seed": "bun run scripts/fresh-start.ts --seed --force"
  }
}
```