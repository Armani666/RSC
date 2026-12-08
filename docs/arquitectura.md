# Suerte Clara · Arquitectura de producto

## 1. Arquitectura y límites de confianza

Next.js App Router y TypeScript sirven páginas públicas, áreas privadas y controladores HTTP. Tailwind CSS y componentes accesibles comparten el sistema visual. Los controladores traducen intención a comandos validados. Servicios de dominio imponen permisos, invariantes y transiciones. Prisma y PostgreSQL son la fuente de verdad. Una transacción incluye datos, auditoría y outbox cuando corresponde. Un worker Node consume la outbox con leases y reintentos. Los comprobantes y evidencias privadas viven en almacenamiento compatible con S3. Redis puede limitar tráfico distribuido o acelerar consultas en producción. La corrección de una reserva depende de PostgreSQL.

```mermaid
flowchart LR
  C[Navegador móvil] --> W[Next.js]
  W --> D[Servicios de dominio]
  D --> P[(PostgreSQL)]
  D --> S[Almacenamiento privado S3]
  P --> J[Workers Node]
  J --> S
  J --> M[WhatsApp Cloud API]
  J --> K[Servicio de firma y claves]
  M --> W
```

Los DTO públicos únicamente contienen campos publicados. Los flujos privados exigen identidad y contexto de tenant. Los callbacks externos requieren autenticidad criptográfica y deduplicación. México es el mercado inicial. Dinero en centavos MXN, instantes UTC y presentación pública en America/Mexico_City. El producto deberá poder aplicar políticas de jurisdicción y requisitos documentales por organización antes de abrir operación comercial.

## 2. Mapa de pantallas

| Área | Rutas | Acción principal |
| --- | --- | --- |
| Pública | `/`, `/rifas`, `/rifas/[slug]` | Descubrir, filtrar activas/próximas/finalizadas y elegir números |
| Comprobante público | `/verificar`, `/resultados`, `/resultados/[slug]`, `/organizaciones/[slug]` | Verificar folio o QR, consultar regla, fuente, entrega e historial |
| Comprador | Selector y checkout en `/rifas/[slug]`, `/apartados/[token]` | Elegir, dar datos, apartar, pagar, enviar comprobante y recuperar boleto |
| Organizador | `/organizador`, `/organizador/rifas/nueva`, `/organizador/rifas/[id]` | Revisar pendientes, crear, editar, publicar, pausar y finalizar |
| Operación | `/organizador/pagos`, `/organizador/compradores`, `/organizador/reportes` | Validar pagos, administrar números y compradores, exportar |
| Configuración | `/organizador/equipo`, `/organizador/metodos`, `/organizador/whatsapp` | Gestionar roles, cuentas bancarias, plantillas y entregas |
| Super Admin | `/super-admin` y subrutas de organizaciones, usuarios, rifas, planes, auditoría, uso e incidentes | Configurar límites, suspender, ver métricas y revisar incidentes con auditoría |

## 3. Recorridos

- **Comprador.** Entra por catálogo o enlace, identifica premio, organizador, regla y fecha. Selecciona números o pide sugerencias disponibles. Introduce nombre, WhatsApp y correo opcional. El servidor aparta y devuelve importe, vigencia, folio e instrucciones. Comprador transfiere o deposita y sube evidencia privada. Operador confirma contra el movimiento bancario. Comprador recupera el boleto por un enlace de acceso y cualquiera verifica el folio o QR con datos mínimos.
- **Organizador.** Wizard de premio y fotos → cantidad de números con presets → precio y venta potencial → fecha → medios de pago → método de selección → WhatsApp → vista previa → publicar. Tras publicar, ve los pagos por revisar y apartados próximos a vencer. Elige una acción por tarea, con contexto y confirmación para acciones irreversibles.
- **Resultado.** El organizador registra y bloquea la regla antes del sorteo. Un operador captura resultado y fuente. Un segundo actor contrasta la fuente y confirma. El visitante consulta la prueba pública y el ganador puede autorizar evidencia de entrega.
- **Super Admin.** Consulta métricas agregadas y resuelve solicitudes de organización, límites, suspensiones e incidentes con un rol de plataforma y MFA. Las acciones privilegiadas llevan motivo, actor y trazabilidad.

## 4. Modelo de datos

| Entidad | Datos clave y restricciones |
| --- | --- |
| User, Session, OrganizationMember | Identidad, factor MFA, hash de sesión revocable. Membresía única por usuario y tenant, rol y estado |
| Organization | Slug público, estado, fecha de alta, estado y fecha de verificación de identidad |
| Plan, Subscription | Límites y derechos versionados configurados en BD, vigencia y relación con organización |
| Raffle | Tenant, slug global público, premio, medios, estado, inicio, fin, población, ancho visual, precio en centavos, límite por cliente, ventana de reserva, fechas |
| Customer | Tenant, nombre, teléfono normalizado E.164, correo opcional. Índice por tenant y teléfono para límites. Conservación configurable de datos |
| Reservation | Tenant y rifa, comprador, folio opaco, estado, instantánea de precio y método, cantidad, total, vencimiento, clave de idempotencia y huella de intención |
| ReservedNumber | Tenant, rifa, reserva opcional, número, estado. Índice único parcial sobre rifa y número mientras ocupa plaza. Historial para consulta y auditoría |
| PaymentMethod | Tenant, tipo, etiqueta, instrucciones, estado. Datos sensibles cifrados donde corresponda |
| Payment | Tenant, reserva, importe esperado/confirmado, moneda, estado, conciliación, revisor y fechas. Referencia bancaria única por cuenta tras normalización |
| PaymentProof | Tenant, reserva/pago, hash SHA-256, objeto privado, MIME, tamaño, análisis y estado. Identidad y ciclo de vida independientes del pago |
| DigitalTicket | UUID, folio aleatorio, tenant, rifa, número, pago, versión, fecha, estado, identificador de clave y firma. Un boleto emitido por asignación confirmada |
| VerificationToken | Hash de token aleatorio, propósito, referencia a reserva o boleto, vigencia y revocación. Índice único en hash |
| DrawRule | Tenant y rifa, fuente admitida, edición y fecha oficiales, campo, dígitos, política de número sin vender o fuera del rango, fecha y hash de bloqueo |
| DrawResult, Winner | Resultado observado, fuente, evidencia, revisores distintos, número calculado, fecha de publicación y ganador pagado cuando aplica |
| PrizeDelivery | Ganador, estado, fecha, consentimiento revocable y evidencias con visibilidad individual |
| WhatsAppConfiguration, Notification | Cuenta y plantillas por tenant, referencias a secretos, eventos habilitados, estado de la entrega, IDs externos y fechas |
| AuditLog, Outbox | Actor, tenant, acción, objeto, IP protegida, User-Agent, correlación, motivo y diff redactado. Outbox duradera con clave de deduplicación |
| RateLimitBucket | Ámbito, ventana y contador, con eliminación periódica. Al escalar, Redis con incrementos atómicos y expiración |

En relaciones privadas, incluir tenant en claves foráneas compuestas y en restricciones de unicidad. Fechas, rangos, estados e importes que la BD pueda comprobar se respaldan con constraints. Los totales usan `bigint` y se serializan con precisión. Índices en estado y caducidad, consultas públicas por slug y estado, y consultas privadas por tenant, recurso y orden de paginación.

## 5. Estados y transiciones

```mermaid
stateDiagram-v2
  [*] --> RESERVED
  RESERVED --> PAYMENT_PENDING: comprobante aceptado para revisión
  RESERVED --> EXPIRED: vence el plazo
  RESERVED --> CANCELLED: cancelación autorizada
  PAYMENT_PENDING --> RESERVED: rechazo y apartado vigente
  PAYMENT_PENDING --> EXPIRED: rechazo y plazo vencido
  PAYMENT_PENDING --> PAID: conciliación y aprobación
  PAYMENT_PENDING --> CANCELLED: cancelación autorizada
  PAID --> REFUNDED: reembolso conciliado
```

| Entidad | Ciclo |
| --- | --- |
| Rifa | DRAFT → SCHEDULED/ACTIVE ↔ PAUSED → ENDED → COMPLETED. El cierre de ventas antecede a la validación del resultado |
| Asignación | Disponibilidad implícita → RESERVED → PAYMENT_PENDING → PAID. EXPIRED y CANCELLED liberan. REFUNDED se rige por la política registrada de devolución y asignación |
| Comprobante | QUARANTINED → CLEAN → IN_REVIEW → ACCEPTED/REJECTED. Infección o formato inválido terminan en REJECTED |
| Pago | PENDING → CONFIRMED/REJECTED. CONFIRMED → REFUNDED mediante acción auditada |
| Boleto | VALID → CANCELLED/REVOKED. El verificador también devuelve PAYMENT_PENDING para un folio de apartado y NOT_FOUND para una referencia desconocida |

Un comprobante limpio enviado a revisión antes del vencimiento aplica una ventana de revisión acotada. Al vencer la revisión se requiere decisión explícita auditada para resolver fondos y plaza. El expirador y el revisor toman los mismos locks y reevalúan el estado.

## 6. Aislamiento multi-tenant

Una membresía activa determina el contexto privado. El cliente puede indicar qué organización quiere abrir y el servidor resuelve la membresía desde sesión, después consulta `tenantId + resourceId` y comprueba la capacidad. Los servicios usan repositorios con contexto obligatorio. FK compuestas impiden enlazar entidades de tenants distintos. Para operación autenticada, añadir RLS con `SET LOCAL` por transacción, rol web sin BYPASSRLS y rol separado para migración. Las proyecciones públicas usan consultas explícitas con campos y estados permitidos. Los workers usan contexto por job y roles mínimos. Las funciones globales de plataforma tienen autorización y rutas separadas.

La Fase 1 usa relaciones compuestas y consultas públicas acotadas. El enlace de apartado es una capacidad aleatoria de 256 bits y solo muestra importe, números, fecha e instrucciones. Identidad, comprobantes y acciones privadas quedan fuera de esa vista. La Fase 2 agrega sesiones, membresías operativas y RLS antes de habilitar rutas privadas.

## 7. RBAC

| Capacidad | SUPER ADMIN | OWNER | ADMINISTRATOR | OPERATOR |
| --- | --- | --- | --- | --- |
| Planes, suspensiones e incidentes | Sí, plano de plataforma | | | |
| Administrar organización y transferir titularidad | Soporte excepcional auditado | Sí, MFA reciente | | |
| Invitar y gestionar equipo | | Sí | Solo operadores y si fue delegado | |
| Crear y editar rifas, números y compradores | | Sí | Sí | Operación acotada |
| Publicar, pausar o cerrar y configurar cuentas | | Sí, MFA reciente | Con permiso y MFA reciente | |
| Revisar comprobantes | | Sí | Sí | Sí, con permiso |
| Aprobar pago o reembolso | | Con permiso y MFA reciente | Con permiso y MFA reciente | Aprobación de pago delegable, sin reembolsos |
| Capturar/validar resultado | | Capacidad asignada | Capacidad asignada | Captura delegable |
| Exportar PII o cambiar WhatsApp | | Sí, MFA reciente | Solo si fue delegado | |

El validador de resultado debe ser distinto del capturista. Las sesiones administrativas usan cookies HttpOnly, Secure y SameSite, expiración, rotación tras autenticación y elevación, revocación y MFA. Mutaciones con cookie requieren protección CSRF. Se autorizan acciones sensibles contra el estado actual de la membresía.

## 8. Arquitectura antifraude

- Validación estricta por endpoint y límites de tamaño antes de parsear. La rifa determina precio, fechas, límites, métodos y estado desde BD. La cantidad se deduce de números únicos.
- Serialización de escritura por rifa en Fase 1, reloj de BD y unicidad parcial como barreras separadas. La recuperación idempotente exige misma huella y devuelve la misma reserva.
- Rate limit por IP confiable, sesión, cuenta, tenant y endpoint según contexto. Señales de riesgo y CAPTCHA adaptativo para abuso demostrado. Observabilidad por correlación, tasas de conflicto, rechazos y repeticiones, con redacción de PII.
- Folios de alta entropía y DTO mínimos. QR enlaza un token opaco, cuya huella se resuelve en el backend. La verificación lee estado actual y comprueba firma del boleto, referencia de pago confirmado y pertenencia a la rifa.
- Ed25519 previsto para firma administrada en producción. Fase 1 usa HMAC-SHA-256 con una llave activa versionada y un conjunto de verificación en el servidor. Canonicalizar ticketId, raffleId, number, paymentId, issuedAt y version. Integrar KMS y preservar versiones de verificación durante rotaciones.
- S3 privado con cuarentena, validación de extensión, firma real, decodificación y límites, escaneo y denegación hasta limpieza. Emitir URLs de descarga cortas tras RBAC. Evidencia pública requiere consentimiento, sin EXIF ni PII visible.
- Auditoría append-only, permiso de inserción separado de lectura y registro de actor/tenant/recurso/IP/UA/correlación/fecha/estados/motivo. En producción replicar fuera del rol de escritura a retención inmutable. Validar OWASP Top 10 y OWASP API Security Top 10 antes de cada habilitación privada.

## 9. Flujo de reservación

1. UI lee un rango acotado o pide sugerencias y envía números, datos, método e idempotencia.
2. El servidor aplica límites de tráfico, valida esquema y toma lock de la rifa. Usa hora de BD al obtener el lock. Comprueba vigencia, máximo disponible, vigencia del método y cupo del comprador.
3. Libera asignaciones vencidas relevantes y comprueba rangos y conflictos en la misma transacción. Lee precio de BD y calcula centavos por cantidad.
4. Inserta comprador o recupera su identidad interna, reserva, folio, capacidad, asignaciones y auditoría. La restricción única parcial cubre la duplicación aunque otro flujo omita un lock.
5. Devuelve folio, números, expiración y pago esperado. Ante conflicto, responde 409 con un mensaje accionable. El worker expira lotes y las lecturas consideran vencimiento aunque el worker se retrase.

## 10. Flujo de pagos

Publicar transferencia, CLABE, cuenta, depósito, OXXO habilitado y medios internacionales configurados por tenant. La reserva conserva una instantánea de las instrucciones para estabilidad frente a cambios de cuenta. El comprobante ingresa por capacidad del apartado a cuarentena. Con análisis limpio se abre revisión. Operador visualiza y concilia importe y referencia con el movimiento acreditado. Una transacción confirma pago, fija asignaciones en PAID, emite boleto(s), registra auditoría y encola notificación. Reintentos deduplican referencia, aprobación y emisión. Rechazo comunica motivo y permite reintentar dentro de vigencia. Reembolso conciliado y revocación actualizan pago y boleto, invalidan la verificación anterior y preservan trazabilidad.

## 11. Flujo de WhatsApp

`NotificationService` consume outbox con plantillas aprobadas por Meta y consentimiento registrado. Eventos configurables de apartado creado, comprobante recibido, pago confirmado, apartado por vencer/vencido, boleto emitido, rifa próxima, resultado y ganador. Worker usa credenciales por tenant desde Secret Manager, respeta cuotas y reintenta con backoff. Almacena destinatario bajo autorización, tipo, plantilla, referencias, providerMessageId, estados y tiempos. Webhook oficial valida firma sobre bytes originales y actualiza monotónicamente ENVIADO/ENTREGADO/FALLIDO con deduplicación. La falla del proveedor nunca revierte una reserva ni un pago.

## 12. Flujo de resultado y entrega

Publicar fecha, fuente oficial permitida, sorteo/campo, últimos N dígitos y contingencia antes del evento. Canonicalizar y sellar el hash de la regla bloqueada con fecha de registro. Para numeración desde cero, conservar ancho y convertir el sufijo a entero. Si el sufijo está fuera de rango o sin boleto pagado, aplicar la contingencia registrada, por ejemplo esperar la siguiente edición oficial. No aplicar un remapeo implícito. Captura manual verificable con URL oficial y evidencia si falta API autorizada. El segundo revisor comprueba fuente, edición, hora posterior al bloqueo y derivación. Publicar en transacción resultado, ganador, auditoría y outbox. Mostrar regla, evidencia, candidato, fuente, ganador enmascarado y consentimiento de entrega. Una corrección autorizada publica una revisión visible con motivo y enlace a la versión anterior.

## 13. Numeración de 50 a 1,000,000,000

Rango inclusivo `start..end`, cardinalidad exacta y ancho visual. Por defecto se inicia en 0, incluso con mil millones de números. Una rifa de mil millones usa 0 a 999,999,999. Almacenar únicamente ocupación y excepciones. El selector maneja páginas acotadas, búsqueda puntual, filtros, salto de rango y azar. Para volúmenes altos se mantiene el mismo costo por página. La disponibilidad de una sugerencia se vuelve a validar al reservar.

Para azar con baja ocupación, muestreo uniforme criptográfico y exclusión de ocupados en lotes. Cuando la ocupación sea intensa, selección exacta de posiciones libres utilizando un índice agregado de ocupación por bloques con actualización transaccional. La Fase 1 usa rechazo acotado y respaldo por huecos con ventanas sobre asignaciones persistidas, sin generar la serie completa. Medir latencia y contención antes de migrar a locks de cubeta y un índice incremental de rangos libres. Toda migración conserva el índice único parcial.

## 14. Contrato HTTP

| Método y ruta | Comportamiento | Acceso |
| --- | --- | --- |
| GET `/api/rifas/[slug]/numeros` | Página acotada o consulta puntual usando `desde` | Público, limitado |
| GET `/api/rifas/[slug]/azar` | Sugerencias disponibles según `cantidad` | Público, limitado |
| POST `/api/rifas/[slug]/apartados` | Valida entrada e Idempotency-Key, crea reserva atómica | Público, limitado |
| GET `/api/verificar` | Folio/token → estado, firma, rifa, números, fecha y resultado publicado si existe | Público, limitado |
| POST `/api/apartados/[token]/comprobantes` | Ingesta privada y estado de análisis | Capacidad de apartado |
| POST `/api/organizador/pagos/[id]/revision` | Decisión e idempotencia; verifica rol y condiciones | Privado |
| POST/PATCH `/api/organizador/rifas` y `/[id]` | Crear, editar y transiciones por acciones autorizadas | Privado |
| POST `/api/organizador/rifas/[id]/resultados` | Captura, revisión independiente y publicación | Privado |
| GET/POST `/api/webhooks/whatsapp` | Verificación de suscripción y estados firmados | Meta |
| `/api/super-admin/*` | Gestión explícita de planes, suspensiones, uso y auditoría | Plataforma |

Errores JSON estructurados, sin detalle interno, con correlation ID operativo. Los cambios de sesión y administración usan métodos de mutación. IDs opacos, paginación por cursor donde corresponda y parámetros validados con listas de valores admitidos.

## 15. Jobs y workers

| Job | Entrega y reintento |
| --- | --- |
| Expiración | Lotes de rifas, mismo lock que reservas, transición condicional y auditoría. Puede ejecutarse concurrentemente |
| Limpieza | Purga de contadores vencidos, artefactos de cuarentena, sesiones y capacidades conforme a retención |
| WhatsApp | Outbox con `FOR UPDATE SKIP LOCKED`, leases, backoff, idempotencia y cola de incidencias |
| Comprobantes y PDFs | Analizar, normalizar y generar desde instantánea de BD. Persistir referencias privadas y estado |
| Resultados | Registrar observación oficial si hay API autorizada. La publicación respeta el control independiente |
| Recordatorios y agregados | Jobs deduplicados por objeto y ventana. Métricas públicas derivadas y reconciliables con BD |

La Fase 1 incluye un worker único de expiración y limpieza. La outbox y los demás consumidores se incorporan conforme a sus módulos.

## 16. Wireframes principales

```text
PORTAL                        RIFA / MÓVIL
[Marca] [Rifas] [Verificar]   [‹ Rifas] [Estado]
[Titular + CTA] [Premio]      [Foto del premio]
[Métricas de BD]              [Título · precio · fecha]
[Activas | Próximas | Final.] [Cuadrícula / Buscar / Al azar]
[Premio] [Premio] [Premio]    [00001] [00002] [00003]
[Ganadores y evidencias]      [3 boletos · $300] [Continuar]

CHECKOUT                      VERIFICAR
[Números + total]             [Folio o QR]
[Nombre] [WhatsApp]           [Verificar boleto]
[Correo opcional]             [Estado actual]
[Método] [Apartar]            [Rifa · números · emisión]
[Folio · vigencia]            [Resultado si se publicó]
[Instrucciones] [Evidencia]

ORGANIZADOR                   SUPER ADMIN
[Nueva rifa] [Pagos]          [Organizaciones] [Planes]
[Pendientes de revisión]      [Uso] [Auditoría] [Incidentes]
[Apartados por vencer]        [Tabla filtrable]
[Mis rifas y progreso]        [Detalle, motivo y acción]
```

## 17. Matriz antifraude

La columna prueba describe una comprobación defensiva de contrato, dominio o aislamiento. Identifica qué debe quedar protegido después de cada operación.

| Caso | Vector | Prevención | Detección | Prueba | Resultado esperado |
| --- | --- | --- | --- | --- | --- |
| Precio alterado | Datos de intención | Esquema estricto, importe en BD | Rechazos de esquema | Contrato de precio | Importe autorizado exacto |
| Cantidad alterada | Cantidad declarada | Derivación desde números únicos | Métrica de inválidos | Conteo derivado | Cantidad consistente |
| Límite por compra | Lista fuera del cupo | Máximos servidor y BD | Alertas de abuso | Borde de límite | Operación rechazada |
| Número ocupado | Plaza activa | Check y unicidad parcial | Conflicto del dominio | Reserva sobre ocupado | Ocupación original |
| Solicitudes simultáneas | Escritura compartida | Locks y constraint | Contención y 409 | Dos reservas concurrentes | Una ganadora |
| Referencia de boleto cambiada | Identidad serializada | Firma canónica | Firma inválida | Integridad de campos | Boleto inválido |
| Boleto ajeno | Ruta privada | Propiedad y DTO público acotado | Denegaciones | Aislamiento de comprador | Sin datos privados |
| Otro tenant | Recurso cruzado | Contexto, FK compuestas y RLS | Accesos denegados | Integridad de relación | Sin lecturas cruzadas |
| Estado de pago declarado | Checkout | Comandos de dominio exclusivos | Campos desconocidos | Contrato de reserva | Reserva pendiente |
| QR no emitido | Referencia opaca | Resolución servidor, hash y firma | Rate limit | Token desconocido | No encontrado |
| Documento modificado | Artefacto exportable | Consulta actual y firma | Divergencia | Integridad de boleto | Estado de BD prevalece |
| Token reutilizado | Enlace con propósito | Vigencia y revocación, un solo uso cuando muta | Contador de reintentos | Token revocado/acción repetida | Sin segunda mutación |
| Rol declarado | Petición privada | Membresía y permiso real | Auditoría de denegación | Matriz RBAC | Sin elevación |
| Referencia de pago cambiada | Vínculo de boleto | FK, pago confirmado y firma | Firma/relación inválida | Pago inconsistente | Sin validación pública |
| Archivo inseguro | Comprobante | Cuarentena, formato y escaneo | Eventos del scanner | Contrato de carga | Sin publicación |
| Límite en paralelo | Varias reservas | Serialización y cupo acumulado | Rechazos por cupo | Reservas concurrentes del comprador | Cupo respetado |
| Regla modificada | Edición fuera de plazo | Bloqueo y hash previo | Historial de revisiones | Inmutabilidad | Regla original |
| Resultado no corroborado | Captura manual | Fuente y doble control | Auditoría de revisores | Separación de funciones | Sin publicación |
| Comprobante duplicado | Hash o referencia | Conciliación y unicidad por cuenta | Duplicados observados | Idempotencia financiera | Sin segundo pago |
| Enumeración | Acceso masivo | Folio opaco y cuotas | Tasa de búsquedas | Cuota de verificador | Respuesta acotada |

## 18. Repositorio

```text
src/app/                  Rutas, páginas y controladores HTTP
src/components/           Componentes y flujos del comprador
src/lib/                  Servicios del dominio, BD, contratos y seguridad
prisma/                   Modelo, migraciones, fixtures y datos de demo
scripts/                  Worker
tests/                    Pruebas defensivas con PostgreSQL real
public/                   Imágenes y fuentes del proyecto
docs/                     Arquitectura y documentación operativa
```

## Plan de implementación por fases

### Primer bloque de Fase 2 implementado

El acceso del organizador valida la contraseña con scrypt y crea sesiones opacas con vencimiento, hash almacenado y cookie HttpOnly, SameSite=Lax. Cada petición privada vuelve a resolver en PostgreSQL la sesión, la membresía activa, el rol y la organización; las organizaciones suspendidas y membresías inactivas pierden acceso inmediatamente. El panel consulta rifas con `organizationId` derivado del contexto autenticado. MFA, RLS y mutaciones operativas permanecen en el alcance posterior de Fase 2.

| Fase | Entrega y criterio de salida |
| --- | --- |
| **1 · Núcleo público y apartados** | Portal, historial y perfiles públicos, selector adaptativo, checkout y enlace de apartado, numeración dispersa, transacciones, expiración, auditoría, verificador con boletos de demostración, visualización de resultados de demostración y pruebas PostgreSQL. La página de apartado muestra instrucciones de ejemplo |
| **2 · Operación y dinero** | Sesiones y MFA, tenants y RLS operativa, RBAC, wizard y dashboard, planes aplicados, medios de pago reales, S3 privado, revisión, conciliación, reembolso, emisión y revocación |
| **3 · Resultados y comunicación** | Reglas inmutables, revisión independiente, resultados oficiales, expedientes de entrega, WhatsApp oficial, outbox, estados y reintentos |
| **4 · Plataforma y escala** | Super Admin, planes/uso avanzados, observabilidad, exportaciones, KMS, backups/restauración, pruebas de carga, indexación densa y endurecimiento operativo |

Cada fase cierra con lint, typecheck, pruebas, revisión de seguridad y guía de variables y ejecución. La Fase 1 se ejecuta en Node con PostgreSQL. Mantener ese contrato evita sustituir la persistencia por una base distinta para una vista previa.
