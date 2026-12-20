// Used when VITE_API_URL is not set, so the dashboard can be demoed offline.
export const sample = {
  scan_id: "DEMO",
  summary: { total: 4, HIGH: 3, MEDIUM: 1, LOW: 0 },
  findings: [
    { check: "S3_PUBLIC_BUCKET", resource: "company-backups", severity: "HIGH", region: "global",
      message: "Bucket policy allows Principal '*'", found_at: new Date().toISOString() },
    { check: "SG_OPEN_TO_WORLD", resource: "sg-0a1b2c3d", severity: "HIGH", region: "ap-south-1",
      message: "SSH (port 22) open to the internet", found_at: new Date().toISOString() },
    { check: "IAM_USER_NO_MFA", resource: "alice", severity: "HIGH", region: "global",
      message: "IAM user has no MFA device (console access)", found_at: new Date().toISOString() },
    { check: "IAM_USER_NO_MFA", resource: "ci-bot", severity: "MEDIUM", region: "global",
      message: "IAM user has no MFA device (no console password)", found_at: new Date().toISOString() },
  ],
};
