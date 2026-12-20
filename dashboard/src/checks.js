// Everything the website knows about each check: plain-language explanation,
// why it matters, and how to fix it (console steps + a CLI command built from the finding).

const portFrom = (msg) => (msg.match(/port (\d+)/) || [])[1];

export const CHECKS = {
  S3_PUBLIC_BUCKET: {
    label: "Public S3 bucket",
    short: "S3",
    what: "Anyone on the internet can read (or list) objects in this bucket, through a public ACL or a bucket policy that allows Principal \"*\".",
    why: "Public buckets are behind many real data leaks: backups, customer files and logs exposed to anyone who guesses the bucket name.",
    steps: [
      "Confirm the bucket doesn't need to be public. Websites should use CloudFront with Origin Access Control instead.",
      "Turn on all four Block Public Access settings for the bucket.",
      "Remove public grants from the bucket ACL and any \"Principal\": \"*\" statement from the bucket policy.",
      "Turn on Block Public Access at the account level so new buckets are protected too.",
    ],
    fix: (f) =>
      `aws s3api put-public-access-block --bucket ${f.resource} \\\n  --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true`,
    docs: "https://docs.aws.amazon.com/AmazonS3/latest/userguide/access-control-block-public-access.html",
  },
  SG_OPEN_TO_WORLD: {
    label: "Open security group",
    short: "Network",
    what: "A security group allows traffic from the whole internet (0.0.0.0/0 or ::/0) to a sensitive port such as SSH, RDP or a database.",
    why: "Bots scan every public IP within minutes and try to log in or exploit the service. Databases should never be reachable from the internet.",
    steps: [
      "Find out who really needs access to this port.",
      "Remove the 0.0.0.0/0 (and ::/0) rule.",
      "Allow only specific IPs (e.g. your office /32), or put the instance behind a VPN or bastion.",
      "For SSH and RDP, prefer AWS Systems Manager Session Manager: no open ports at all.",
    ],
    fix: (f) => {
      const port = portFrom(f.message);
      const region = f.region !== "global" ? ` --region ${f.region}` : "";
      return port
        ? `aws ec2 revoke-security-group-ingress --group-id ${f.resource} \\\n  --protocol tcp --port ${port} --cidr 0.0.0.0/0${region}`
        : `aws ec2 revoke-security-group-ingress --group-id ${f.resource} \\\n  --ip-permissions 'IpProtocol=-1,IpRanges=[{CidrIp=0.0.0.0/0}]'${region}`;
    },
    docs: "https://docs.aws.amazon.com/vpc/latest/userguide/vpc-security-groups.html",
  },
  IAM_USER_NO_MFA: {
    label: "IAM user without MFA",
    short: "Identity",
    what: "This IAM user has no multi-factor authentication device. HIGH if the user can sign in to the AWS console, MEDIUM if they only use access keys.",
    why: "Without MFA, a single phished or reused password gives an attacker the user's full permissions.",
    steps: [
      "Console users: IAM → Users → the user → Security credentials → Assign MFA device (an authenticator app or security key).",
      "Add a policy that denies most actions unless aws:MultiFactorAuthPresent is true.",
      "Key-only users (apps, CI): MFA doesn't protect access keys, so replace the keys with an IAM role, or rotate them regularly.",
      "Better still: move people to IAM Identity Center (single sign-on) with MFA enforced.",
    ],
    fix: (f) =>
      f.severity === "HIGH"
        ? `# Who is affected, and do they have MFA?\naws iam list-mfa-devices --user-name ${f.resource}\n# Then assign a device in the console: IAM → Users → ${f.resource} → Security credentials`
        : `# Key-only user: check key age, then rotate or replace with a role\naws iam list-access-keys --user-name ${f.resource}`,
    docs: "https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_mfa_enable_virtual.html",
  },
};

export const unknownCheck = (id) => ({
  label: id, short: "Other", what: "A finding from a check this website doesn't describe yet.",
  why: "", steps: [], fix: () => "", docs: "",
});

export const SEVERITIES = ["HIGH", "MEDIUM", "LOW"];
export const WEIGHT = { HIGH: 10, MEDIUM: 4, LOW: 1 };

// A simple, explainable score: start at 100, subtract per finding.
export const scoreOf = (findings) =>
  Math.max(0, 100 - findings.reduce((s, f) => s + (WEIGHT[f.severity] || 0), 0));

export const keyOf = (f) => `${f.check}|${f.resource}|${f.message}`;
