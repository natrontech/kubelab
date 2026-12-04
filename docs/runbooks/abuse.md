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
- No row, but `SELECT id, state FROM vm WHERE ip::inet >>= '<address>'::inet` finds the VM: it sat in the warm pool without a learner. Check the proxy logs for that VM id.
- Nothing at all: the address is not ours. Say so in the statement.
- `u.email` is empty: the account was deleted after the lab ran. The log keeps the user id for 90 days.

## 3. Stop it

In Admin, Users, search the email and choose Suspend. This signs the account out and stops its lab. The VM is rebuilt or deleted on release.

If you cannot tell who it is, or it keeps happening, use the kill switch on the Admin page ("Stop all new labs"). Running labs keep running, so suspend the account as well.

## 4. Keep evidence

Do not delete the account or its archive for 90 days. Save:

- the rows from step 2;
- the egress proxy and DNS logs for the VM id in that time window;
- the lab archive `state/<user_id>.tar.gz` in object storage, if one exists.

## 5. Answer Hetzner

Reply in the Hetzner Console under the abuse report, within one hour of receiving it:

- what caused the traffic, as far as known;
- that the account was suspended and its lab stopped, with the time in UTC;
- what prevents a repeat (egress allowlist, rate limits, the suspension).

Write the incident into kubelab-ops with the report id.
