# Containers, cloud and delivery

Getting code to production safely and repeatedly: build artifacts, containers, pipelines, environments, rollouts, and the operational platform underneath. The aim is boring deployments that can be reversed.

## What to learn, in order

1. The Linux and shell basics you need daily: processes, signals, file permissions, environment variables, `systemd`, logs, `ssh`.
2. Containers: images and layers, Dockerfiles, minimal and non-root images, health checks, signals and graceful shutdown inside containers.
3. Configuration and secrets: twelve-factor configuration, secret stores, rotation.
4. Continuous integration and delivery: fast pipelines, artifact promotion, trunk-based development, feature flags.
5. Release strategies: rolling, blue/green, canary, dark launches; database migrations that tolerate two versions (expand and contract); rollback plans.
6. Orchestration: Kubernetes objects (pods, deployments, services, probes, resource requests and limits), autoscaling, disruption budgets.
7. Infrastructure as code: declarative infrastructure, state, review and drift.
8. Cloud foundations: networking (VPCs, security groups), identity and access management, managed databases and queues, cost awareness.
9. Reliability of delivery: DORA metrics, change failure rate, mean time to restore.

## Official documentation

- [Docker: get started](https://docs.docker.com/get-started/), [Dockerfile best practices](https://docs.docker.com/build/building/best-practices/), [Docker Compose](https://docs.docker.com/compose/).
- [Kubernetes basics tutorial](https://kubernetes.io/docs/tutorials/kubernetes-basics/), [probes](https://kubernetes.io/docs/concepts/workloads/pods/probes/), [Kubernetes the Hard Way](https://github.com/kelseyhightower/kubernetes-the-hard-way).
- [GitHub Actions documentation](https://docs.github.com/en/actions), [Terraform documentation](https://developer.hashicorp.com/terraform/docs), [Fly.io documentation](https://fly.io/docs/), [nginx documentation](https://nginx.org/en/docs/), [Caddy documentation](https://caddyserver.com/docs/).
- [AWS Well-Architected Framework](https://aws.amazon.com/architecture/well-architected/), [Google Cloud architecture framework](https://cloud.google.com/architecture/framework).
- [CNCF landscape](https://landscape.cncf.io/): a map of the cloud-native tooling space (use as an index, not a shopping list).

## Practices and reading

- [The Twelve-Factor App](https://12factor.net/).
- [DORA research and metrics](https://dora.dev/): what the evidence says separates high-performing delivery.
- [Trunk Based Development](https://trunkbaseddevelopment.com/), [Feature Toggles](https://martinfowler.com/articles/feature-toggles.html), [Blue-green deployment](https://martinfowler.com/bliki/BlueGreenDeployment.html), [Canary release](https://martinfowler.com/bliki/CanaryRelease.html), [Parallel change (expand and contract)](https://martinfowler.com/bliki/ParallelChange.html).
- [Release engineering](https://sre.google/sre-book/release-engineering/) (Google SRE).
- [Online migrations at scale](https://stripe.com/blog/online-migrations) (Stripe).
- [Node.js best practices: Docker](https://github.com/goldbergyoni/nodebestpractices#6-going-to-production-practices).

## Linux and tooling fundamentals

- [The Linux Command Line](https://linuxcommand.org/tlcl.php) (free book) and [MIT: The Missing Semester of Your CS Education](https://missing.csail.mit.edu/) (shell, editors, version control, debugging, security).
- [Pro Git](https://git-scm.com/book/en/v2): the whole version control model, free online.

## Videos

- [Kelsey Hightower and Liz Rice style walkthroughs](https://www.youtube.com/@KubeCon): KubeCon talks on running real clusters.
- [Google Cloud Tech](https://www.youtube.com/@GoogleCloudTech) and [AWS Events](https://www.youtube.com/@AWSEventsChannel): official architecture and service talks.

## Practice in this repository

- Lessons: [09.04 graceful shutdown](../../tracks/node/09-reliability/04-graceful-shutdown), [03.01 configuration from the environment](../../tracks/node/03-node/01-config-from-env), [06.08 migrations](../../tracks/node/06-databases/08-migrations), [10.03 health checks](../../tracks/node/10-operations/03-health-checks).
- Guide: [delivery and migrations](../../guides/delivery-and-migrations.md).
- Project: [mini-git](../../projects/mini-git/README.md) (the model under every pipeline).
- Templates: [runbook](../templates/runbook.md).
