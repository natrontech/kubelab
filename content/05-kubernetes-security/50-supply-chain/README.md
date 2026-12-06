Every image in your cluster carries code that someone else wrote and built. Supply chain security keeps that code small, known and trusted: a minimal base image, a list of what is inside, a rule about which registries may deliver images, and scans of manifests and images before they run.

## You will learn how to
- Shrink a base image, pin its version and run the app as a user other than root
- Generate an SPDX SBOM of an image with bom and look up a package version in it
- Allow images from one registry only with a ValidatingAdmissionPolicy
- Harden a Deployment until kubesec finds no critical issue
- Scan the images of running workloads with Trivy and remove the vulnerable ones
