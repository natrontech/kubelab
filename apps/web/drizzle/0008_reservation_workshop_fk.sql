-- Reservations of deleted workshops would keep warm VMs that no admin can end.
DELETE FROM "pool_reservation" WHERE "workshop_id" IS NOT NULL AND "workshop_id" NOT IN (SELECT "id" FROM "workshop");--> statement-breakpoint
ALTER TABLE "pool_reservation" ADD CONSTRAINT "pool_reservation_workshop_id_workshop_id_fk" FOREIGN KEY ("workshop_id") REFERENCES "public"."workshop"("id") ON DELETE cascade ON UPDATE no action;
