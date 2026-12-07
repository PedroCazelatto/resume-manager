---
checked_at: 2026-11-10T17:36:39.951Z
review:
  reviewed_at: 2026-11-10T17:38:10.903Z
  model: qwen3.5:27b-int4
  current: true
failures:
  - check: review
    where: summary
    claim: Senior backend developer with over five years of experience building event-driven services on AWS using TypeScript and Node.js. Proven track record of optimizing system performance and migrating monolithic architectures to scalable microservices. Passionate about mentoring junior developers and fostering a collaborative engineering culture.
    problem: The profile does not state that the candidate has over five years of experience, as their career started in March 2019.
    dismissed: false
  - check: review
    where: skills[1].items[1]
    claim: Kubernetes (Amazon EKS)
    problem: The skills file lists 'Kubernetes (Amazon EKS)' but the profile only mentions deploying to Amazon EKS without explicitly listing Kubernetes as a separate skill.
    dismissed: false
---
