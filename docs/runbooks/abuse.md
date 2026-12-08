# Abuse report

Hetzner forwards abuse reports about traffic from our lab VMs and expects a statement within one hour. Work through these steps in order.

## 1. Read the report

Note the source address, the time and the kind of abuse. Convert the time to UTC.

## 2. Find the learner

Learner VMs are IPv6-only and `vm_assignment.ip` holds each VM's /64.

```sql
SELECT a.user_id, u.email, a.environment_id, a.vm_id, a.ip, a.started_at, a.ended_at
FROM vm_assignment a
LEFT JOIN "user" u ON u.id = a.user_id
WHERE a.ip::inet >>= '2001:db8:1:2::5'::inet
  AND a.started_at <= '2026-12-04 21:00+00'
  AND coalesce(a.ended_at, now()) >= '2026-12-04 20:00+00';
```

- One row: that account held the VM at that time.
- No row, but `SELECT id, state FROM vm WHERE ip::inet >>= '<address>'::inet` finds the VM: it sat in the warm pool without a learner. Check the proxy logs for that VM id. A quarantined VM keeps its last learner until it is deleted: look it up under Quarantine on the Fleet page.
- Nothing at all: the address is not ours. Say so in the statement.
- `u.email` is empty: the account was deleted after the lab ran. The log keeps the user id for 90 days.

## 3. Stop it

Order matters: quarantine first, then suspend.

1. If the lab still runs, open Admin, Fleet and choose Quarantine on its row (or Quarantine machine on the user's page). The machine loses internet access within seconds, what a normal save keeps goes to the evidence archive (the k3s state and storage, `/root`, the k3s config; not `/tmp` or other paths), and it is deleted after 24 h. The account cannot start labs while the machine is held.
2. Then, in Admin, Users, search the email and choose Suspend. This signs the account out and stops its renewals.

Suspend alone stops the lab like a normal stop: the VM is rebuilt or deleted and nothing is kept as evidence. A quarantine after a suspend finds no running lab.

The VM keeps its connection to the gateway's address (TCP 443) during the quarantine. It also keeps internet access if the gateway is down, because the platform node holds on to the last prefix list it received.

If you cannot tell who it is, or it keeps happening, use the kill switch on the Admin page ("Stop all new labs"). Running labs keep running, so suspend the account as well.

## 4. Keep evidence

Do not delete the account or its archive for 90 days. Save:

- the rows from step 2;
- the egress proxy and DNS logs for the VM id in that time window;
- the lab archive `state/<user_id>.tar.gz` in object storage, if one exists;
- after a quarantine, the evidence archive `evidence/<vm_id>.tar.gz`. It is deleted automatically after 90 days.

Both archives are written by the VM, where the learner is root: treat them as unverified and possibly hostile. List them first with `tar -tzvf`, and extract them only as a normal user inside a throwaway VM.

## 5. Answer Hetzner

Reply in the Hetzner Console under the abuse report, within one hour of receiving it:

- what caused the traffic, as far as known;
- that the account was suspended and its lab stopped, with the time in UTC;
- what prevents a repeat (egress allowlist, rate limits, the suspension).

Write the incident into kubelab-ops with the report id.
