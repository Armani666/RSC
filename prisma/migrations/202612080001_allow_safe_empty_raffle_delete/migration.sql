-- Preserve DrawRule immutability except when an authorized server transaction
-- removes an empty, unfeatured raffle that has no published result.
DROP TRIGGER "immutable_draw_rule" ON "DrawRule";

CREATE OR REPLACE FUNCTION reject_immutable_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'DrawRule' AND TG_OP = 'DELETE' THEN
    IF current_setting('suerte_clara.allow_empty_raffle_rule_delete', true) IS DISTINCT FROM 'on'
       OR EXISTS (SELECT 1 FROM "DrawResult" WHERE "ruleId" = OLD."id")
       OR EXISTS (SELECT 1 FROM "Raffle" WHERE "id" = OLD."raffleId" AND "featured" = true)
       OR EXISTS (SELECT 1 FROM "Reservation" WHERE "raffleId" = OLD."raffleId")
       OR EXISTS (SELECT 1 FROM "ReservedNumber" WHERE "raffleId" = OLD."raffleId")
       OR EXISTS (SELECT 1 FROM "DigitalTicket" WHERE "raffleId" = OLD."raffleId") THEN
      RAISE EXCEPTION 'Record is immutable' USING ERRCODE = '55000';
    END IF;
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'Record is immutable' USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER "immutable_draw_rule"
BEFORE UPDATE OR DELETE ON "DrawRule"
FOR EACH ROW EXECUTE FUNCTION reject_immutable_change();

CREATE TRIGGER "immutable_draw_rule_truncate"
BEFORE TRUNCATE ON "DrawRule"
FOR EACH STATEMENT EXECUTE FUNCTION reject_immutable_change();
