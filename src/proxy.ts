import { NextResponse, type NextRequest } from 'next/server';
import { getSessionCookie } from 'better-auth/cookies';

// Contrôle rapide : sans cookie de session, renvoyer vers la connexion.
// La vraie vérification (session valide, 2FA, rôle) est faite côté serveur dans chaque page et action.
export function proxy(request: NextRequest){
  if (!getSessionCookie(request)) return NextResponse.redirect(new URL('/connexion', request.url));
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api/auth|connexion|mot-de-passe-oublie|reinitialiser|_next/static|_next/image|favicon.ico).*)'],
};
