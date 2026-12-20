"""Run the scanner from your laptop: python -m scanner [--region ap-south-1 ...]"""
import argparse
import json

from scanner.checks import run_all_checks

p = argparse.ArgumentParser(description="Scan an AWS account for common misconfigurations")
p.add_argument("--region", action="append", help="region(s) to scan security groups in")
args = p.parse_args()

findings = run_all_checks(regions=args.region)
for f in findings:
    print(f"[{f['severity']:6}] {f['check']:18} {f['resource']:30} {f['message']}")
print(f"\n{len(findings)} finding(s)")
with open("findings.json", "w") as fh:
    json.dump(findings, fh, indent=2)
