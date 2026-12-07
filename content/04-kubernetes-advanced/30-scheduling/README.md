The scheduler decides where a pod runs and which pod goes first when space runs out. Administrators steer it with priorities and affinity rules, and protect running workloads from planned disruptions such as a node drain. These exercises cover the three tools the CKA asks about most.

## You will learn how to
- Keep a minimum of replicas running during a drain with a PodDisruptionBudget
- Give important workloads a higher priority with a PriorityClass
- Find out why pods with a pod anti-affinity rule stay Pending
