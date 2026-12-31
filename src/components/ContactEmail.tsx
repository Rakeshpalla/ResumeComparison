export const CONTACT_EMAIL = "davidbuild20@gmail.com";

export function ContactEmail() {
  return (
    <a className="link" href={`mailto:${CONTACT_EMAIL}`}>
      {CONTACT_EMAIL}
    </a>
  );
}
