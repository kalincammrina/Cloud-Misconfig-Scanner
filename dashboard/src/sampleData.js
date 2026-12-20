// Demo data, used when VITE_API_URL is not set, so the site works without AWS.
// Same shape the misconfig-api Lambda returns, plus an optional "history" list.
const now = Date.now();
const ago = (h) => new Date(now - h * 3600e3).toISOString();

const f = (check, resource, severity, message, region, hours) =>
  ({ check, resource, severity, message, region, found_at: ago(hours) });

export const sample = {
  scan_id: "20261220T060000Z-4f2a1c",
  demo: true,
  findings: [
    f("S3_PUBLIC_BUCKET", "company-backups-prod", "HIGH", "Bucket policy allows Principal '*'", "global", 0.2),
    f("S3_PUBLIC_BUCKET", "marketing-assets-2026", "HIGH", "ACL grants READ to AllUsers", "global", 0.2),
    f("SG_OPEN_TO_WORLD", "sg-0a1b2c3d4e5f60718", "HIGH", "SSH (port 22) open to the internet", "ap-south-1", 0.2),
    f("SG_OPEN_TO_WORLD", "sg-09f8e7d6c5b4a3921", "HIGH", "All traffic open to the internet", "ap-south-1", 0.2),
    f("SG_OPEN_TO_WORLD", "sg-0123abcd4567ef890", "HIGH", "MySQL (port 3306) open to the internet", "us-east-1", 0.2),
    f("SG_OPEN_TO_WORLD", "sg-0fedcba9876543210", "HIGH", "RDP (port 3389) open to the internet", "us-east-1", 0.2),
    f("IAM_USER_NO_MFA", "alice", "HIGH", "IAM user has no MFA device (console access)", "global", 0.2),
    f("IAM_USER_NO_MFA", "rahul.dev", "HIGH", "IAM user has no MFA device (console access)", "global", 0.2),
    f("IAM_USER_NO_MFA", "ci-deploy-bot", "MEDIUM", "IAM user has no MFA device (no console password)", "global", 0.2),
    f("IAM_USER_NO_MFA", "legacy-etl", "MEDIUM", "IAM user has no MFA device (no console password)", "global", 0.2),
    f("S3_PUBLIC_BUCKET", "old-logs-archive", "LOW", "Could not inspect bucket: AccessDenied", "global", 0.2),
  ],
  // newest last: one scan every 6 hours
  history: [
    { scan_id: "20261218T120000Z", at: ago(42), HIGH: 4, MEDIUM: 3, LOW: 1 },
    { scan_id: "20261218T180000Z", at: ago(36), HIGH: 5, MEDIUM: 3, LOW: 1 },
    { scan_id: "20261219T000000Z", at: ago(30), HIGH: 5, MEDIUM: 2, LOW: 1 },
    { scan_id: "20261219T060000Z", at: ago(24), HIGH: 7, MEDIUM: 2, LOW: 1 },
    { scan_id: "20261219T120000Z", at: ago(18), HIGH: 9, MEDIUM: 2, LOW: 2 },
    { scan_id: "20261219T180000Z", at: ago(12), HIGH: 8, MEDIUM: 2, LOW: 1 },
    { scan_id: "20261220T000000Z", at: ago(6), HIGH: 8, MEDIUM: 2, LOW: 1 },
    { scan_id: "20261220T060000Z", at: ago(0.2), HIGH: 8, MEDIUM: 2, LOW: 1 },
  ],
};
