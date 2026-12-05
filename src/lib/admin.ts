import { doc, getDoc, type Firestore } from 'firebase/firestore'
import { db } from '../firebase'

/**
 * Cuentas admin: no pagan y no tienen tope de cuota.
 *
 * El admin se marca con el documento `admins/{uid}`, que sólo escribe el Admin
 * SDK (`node scripts/set-admin.mjs <email>`). Ningún email vive en el código:
 * las reglas, el proxy y la UI leen el mismo documento.
 */

/** Lee `admins/{uid}`. Devuelve false si no hay documento o si falla la red. */
export async function fetchIsAdmin(uid: string, firestore: Firestore | null = db): Promise<boolean> {
  if (!firestore) return false
  try {
    const snap = await getDoc(doc(firestore, 'admins', uid))
    return snap.exists()
  } catch {
    return false
  }
}
