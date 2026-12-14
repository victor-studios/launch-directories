# Security policy

This repository is a dataset and a few scripts that send read-only GET requests. It handles no accounts and no secrets.

## Reporting

Please **do not open a public issue** for a security problem. On this repository, open **Security → Report a vulnerability**. We aim to answer within 48 hours.

Things worth a private report:

- An entry whose address now serves malware, phishing or a scam. (A place that is merely dead or parked is an ordinary issue.)
- A way to make `scripts/check-links.ts` or the link-check workflow send anything other than a GET, write outside the repository, or run text taken from a fetched page.
- Private information in the data, such as a personal email address or a referral link. The validator refuses both, so one that got through is a bug.

## Supported versions

The latest release. Before 1.0, fixes are not back-ported.
