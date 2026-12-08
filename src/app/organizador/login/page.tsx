import { redirect } from "next/navigation";
import { loginOrganizer } from "@/app/organizador/actions";
import { currentOrganizer } from "@/lib/organizer";

export const metadata = { title: "Acceso de organizador" };

export default async function OrganizerLoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await currentOrganizer()) redirect("/organizador");
  const { error } = await searchParams;
  return <section className="section">
    <div className="wrap organizer-login-wrap">
      <div className="organizer-login">
        <p className="eyebrow">Área privada</p>
        <h1>Acceso de organizador</h1>
        <p>Inicia sesión con una cuenta que pertenezca a una organización activa.</p>
        {error ? <p className="form-error" role="alert">No pudimos validar el correo y la contraseña o la cuenta no tiene acceso activo.</p> : null}
        <form action={loginOrganizer} className="organizer-form">
          <label htmlFor="organizer-email">Correo electrónico</label>
          <input id="organizer-email" name="email" type="email" autoComplete="username" maxLength={254} required />
          <label htmlFor="organizer-password">Contraseña</label>
          <input id="organizer-password" name="password" type="password" autoComplete="current-password" maxLength={1024} required />
          <button className="button button-dark" type="submit">Iniciar sesión</button>
        </form>
      </div>
    </div>
  </section>;
}
