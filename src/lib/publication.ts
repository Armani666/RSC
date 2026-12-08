export function publicationIssue(description: string, status: string, paymentMethodCount?: number) {
  if (status !== "DRAFT" && description.trim().length < 30) return "Para publicar la rifa, escribe una descripción de al menos 30 caracteres.";
  if (status === "ACTIVE" && paymentMethodCount !== undefined && paymentMethodCount < 1) return "Antes de activar la rifa, configura al menos un método de pago.";
  return null;
}

export function shouldRegisterDrawRule(previousStatus: string, nextStatus: string, ruleAlreadyExists: boolean) {
  return previousStatus === "DRAFT" && nextStatus !== "DRAFT" && !ruleAlreadyExists;
}
