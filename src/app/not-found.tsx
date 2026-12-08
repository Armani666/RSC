import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";

export default function NotFound() {
  return <section className="wrap section narrow standalone not-found-page">
    <span className="not-found-icon"><Compass size={30} aria-hidden="true" /></span>
    <div className="page-heading"><p className="eyebrow">ERROR 404</p><h1>Página no encontrada</h1>
      <p>El enlace no existe o la página fue movida. Puedes volver al inicio y continuar desde ahí.</p></div>
    <Link className="button button-dark" href="/"><ArrowLeft size={18} aria-hidden="true" />Regresar al inicio</Link>
  </section>;
}
