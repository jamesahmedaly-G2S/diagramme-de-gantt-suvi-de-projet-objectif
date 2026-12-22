import { Resend } from 'resend';

const APP = 'Suivi de projet G2S';

function layout(title: string, body: string, cta: { label: string; url: string }, foot: string){
  const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#f6f8fa;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#1f2328">
  <div style="max-width:520px;margin:24px auto;background:#fff;border:1px solid #d0d7de;border-radius:10px;padding:24px">
    <p style="margin:0 0 6px;font-size:12px;color:#656d76">${APP}</p>
    <h1 style="margin:0 0 14px;font-size:18px">${esc(title)}</h1>
    ${body}
    <p style="margin:22px 0"><a href="${esc(cta.url)}" style="background:#0969da;color:#fff;text-decoration:none;padding:10px 16px;border-radius:6px;font-weight:600;display:inline-block">${esc(cta.label)}</a></p>
    <p style="font-size:12px;color:#656d76;margin:0">${foot}</p>
    <p style="font-size:11px;color:#8c959f;margin:14px 0 0;word-break:break-all">Si le bouton ne fonctionne pas, copiez ce lien : ${esc(cta.url)}</p>
  </div></body></html>`;
}

async function send(to: string, subject: string, html: string, url: string){
  const key = process.env.RESEND_API_KEY;
  if (!key){
    // Sans Resend (développement) : le lien est affiché dans la console du serveur
    console.log(`\n[e-mail non envoyé : RESEND_API_KEY absente]\n  À : ${to}\n  Objet : ${subject}\n  Lien : ${url}\n`);
    return;
  }
  const resend = new Resend(key);
  const { error } = await resend.emails.send({ from: process.env.EMAIL_FROM || `${APP} <onboarding@resend.dev>`, to, subject, html });
  if (error) throw new Error(`Envoi de l'e-mail impossible : ${error.message}`);
}

export async function sendInvitationEmail(to: string, name: string, url: string){
  const html = layout(`Bienvenue ${name}`,
    `<p style="line-height:1.5">Vous êtes invité(e) à rejoindre la plateforme de suivi de projet. Choisissez votre mot de passe, puis configurez la double authentification avec une application comme Microsoft Authenticator ou Google Authenticator.</p>`,
    { label: 'Créer mon mot de passe', url }, 'Ce lien est valable 48 heures. Passé ce délai, demandez une nouvelle invitation à un administrateur.');
  await send(to, `Invitation : ${APP}`, html, url);
}

export async function sendResetPasswordEmail(to: string, name: string, url: string){
  const html = layout('Changer votre mot de passe',
    `<p style="line-height:1.5">Bonjour ${name}, une demande de changement de mot de passe a été faite pour votre compte. Si elle ne vient pas de vous, ignorez cet e-mail : votre mot de passe actuel reste valable.</p>`,
    { label: 'Choisir un nouveau mot de passe', url }, 'Ce lien est valable 48 heures et ne peut servir qu\'une fois.');
  await send(to, `Changement de mot de passe : ${APP}`, html, url);
}
