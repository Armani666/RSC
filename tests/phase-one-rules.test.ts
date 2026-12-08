import assert from "node:assert/strict";
import { test } from "node:test";
import { evidenceSite, parseEvidenceUrl } from "../src/lib/evidence";
import { packagePriceCents, parseAdditionalPrizeLines, parsePackageLines, validatePackagePurchase } from "../src/lib/ticket-packages";
import { publicationIssue, shouldRegisterDrawRule } from "../src/lib/publication";
import { raffleDeletionBlockReason } from "../src/lib/raffle-deletion";
import { winnerStoryNeedsConsent } from "../src/lib/winner-story";
import { splitDrawValueForRule } from "../src/lib/result-proof";
import { testRafflePurgeIssue } from "../src/lib/test-raffle-purge";

test("el contenido público del ganador requiere autorización, pero se puede limpiar", () => {
  assert.equal(winnerStoryNeedsConsent({ photoUrl: null, testimonial: "", publicationUrl: null }), false);
  assert.equal(winnerStoryNeedsConsent({ photoUrl: null, testimonial: "   ", publicationUrl: null }), false);
  assert.equal(winnerStoryNeedsConsent({ photoUrl: "https://sitio.com/foto.jpg", testimonial: "", publicationUrl: null }), true);
  assert.equal(winnerStoryNeedsConsent({ photoUrl: null, testimonial: "Autorizo", publicationUrl: null }), true);
  assert.equal(winnerStoryNeedsConsent({ photoUrl: null, testimonial: "", publicationUrl: "https://instagram.com/p/123" }), true);
});

test("paquetes validan cantidades, regalos y una sola marca de más elegido", () => {
  assert.deepEqual(parsePackageLines("1:0\n3:0\n5:1:más elegido"), [
    { quantity: 1, gift: 0, featured: false }, { quantity: 3, gift: 0, featured: false },
    { quantity: 5, gift: 1, featured: true },
  ]);
  assert.throws(() => parsePackageLines("3:0:más elegido\n5:1:más elegido"));
  assert.equal(packagePriceCents(2500, 3), 7500);
});

test("el límite considera boletos de regalo y el total cobra solo boletos pagados", () => {
  assert.equal(validatePackagePurchase({ assignedQuantity: 6, paidQuantity: 5, previousQuantity: 0, maxPerBuyer: 6 }), null);
  assert.match(validatePackagePurchase({ assignedQuantity: 6, paidQuantity: 5, previousQuantity: 1, maxPerBuyer: 6 }) ?? "", /hasta 6 boletos/);
  assert.match(validatePackagePurchase({ assignedQuantity: 2, paidQuantity: 3, previousQuantity: 0, maxPerBuyer: 10 }) ?? "", /no son válidos/);
});

test("premios extra exigen una regla y evidencia solo acepta sitios permitidos", () => {
  assert.deepEqual(parseAdditionalPrizeLines("Motocicleta | Últimos 3 dígitos"), [{ name: "Motocicleta", rule: "Últimos 3 dígitos" }]);
  assert.throws(() => parseAdditionalPrizeLines("Motocicleta"));
  assert.equal(evidenceSite("https://www.youtube.com/watch?v=abc"), "YouTube");
  assert.equal(evidenceSite("https://www.facebook.com/watch/abc"), "Facebook");
  assert.equal(evidenceSite("https://www.gob.mx/loterianacional"), "Lotería Nacional");
  assert.equal(parseEvidenceUrl("https://fake-youtube.com/video"), null);
  assert.equal(parseEvidenceUrl("http://youtube.com/video"), null);
});

test("la publicación exige descripción suficiente y método antes de activar", () => {
  assert.match(publicationIssue("test", "SCHEDULED") ?? "", /30 caracteres/);
  assert.match(publicationIssue("Descripción completa para publicar esta rifa", "ACTIVE", 0) ?? "", /método de pago/);
  assert.equal(publicationIssue("Descripción completa para publicar esta rifa", "SCHEDULED", 0), null);
});

test("volver a programar una rifa conserva su regla existente sin duplicarla", () => {
  assert.equal(shouldRegisterDrawRule("DRAFT", "SCHEDULED", false), true);
  assert.equal(shouldRegisterDrawRule("DRAFT", "SCHEDULED", true), false);
  assert.equal(shouldRegisterDrawRule("DRAFT", "DRAFT", false), false);
});

test("solo bloquea eliminar rifas destacadas, con movimientos o con resultado", () => {
  const emptyPublished = { featured: false, reservations: 0, numbers: 0, tickets: 0, hasResult: false };
  assert.equal(raffleDeletionBlockReason(emptyPublished), null);
  assert.equal(raffleDeletionBlockReason({ ...emptyPublished, featured: true }), "FEATURED");
  assert.equal(raffleDeletionBlockReason({ ...emptyPublished, reservations: 1 }), "MOVEMENTS");
  assert.equal(raffleDeletionBlockReason({ ...emptyPublished, numbers: 1 }), "MOVEMENTS");
  assert.equal(raffleDeletionBlockReason({ ...emptyPublished, tickets: 1 }), "MOVEMENTS");
  assert.equal(raffleDeletionBlockReason({ ...emptyPublished, hasResult: true }), "RESULT");
});

test("resalta los últimos dígitos de la regla y verifica que coincidan con el boleto ganador", () => {
  assert.deepEqual(splitDrawValueForRule("123456", 3, 456), { prefix: "123", suffix: "456", matches: true });
  assert.deepEqual(splitDrawValueForRule("00023", 2, 23), { prefix: "000", suffix: "23", matches: true });
  assert.deepEqual(splitDrawValueForRule("123456", 3, 123), { prefix: "123", suffix: "456", matches: false });
  assert.equal(splitDrawValueForRule("12X456", 3, 456), null);
  assert.equal(splitDrawValueForRule("123", 4, 456), null);
});

test("la purga de rifa de prueba exige dueño, rifa finalizada, sin resultado y confirmación del nombre", () => {
  const confirmed = { role: "OWNER", status: "COMPLETED", featured: false, hasResult: false,
    raffleName: "Rifa de prueba", confirmedName: "Rifa de prueba", confirmedTestData: true };
  assert.equal(testRafflePurgeIssue(confirmed), null);
  assert.equal(testRafflePurgeIssue({ ...confirmed, role: "OPERATOR" }), "ROLE");
  assert.equal(testRafflePurgeIssue({ ...confirmed, status: "ACTIVE" }), "PROTECTED");
  assert.equal(testRafflePurgeIssue({ ...confirmed, hasResult: true }), "PROTECTED");
  assert.equal(testRafflePurgeIssue({ ...confirmed, featured: true }), "PROTECTED");
  assert.equal(testRafflePurgeIssue({ ...confirmed, confirmedName: "Otra rifa" }), "CONFIRMATION");
  assert.equal(testRafflePurgeIssue({ ...confirmed, confirmedTestData: false }), "CONFIRMATION");
});
