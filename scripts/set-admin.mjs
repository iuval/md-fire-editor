#!/usr/bin/env node
// Marca (o desmarca) una cuenta como admin: crea o borra `admins/{uid}`.
//
// El flag no vive en el repo: lo escribe el Admin SDK con tus credenciales de
// Google Cloud (`gcloud auth application-default login`), y las reglas no dejan
// que ningún cliente lo cree.
//
//   node scripts/set-admin.mjs persona@ejemplo.com                 # proyecto default
//   node scripts/set-admin.mjs persona@ejemplo.com --project firemd-staging
//   node scripts/set-admin.mjs persona@ejemplo.com --revoke
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'

// firebase-admin es dependencia del proxy (server/), no de la app.
const require = createRequire(new URL('../server/package.json', import.meta.url))
const { initializeApp, applicationDefault } = require('firebase-admin/app')
const { getAuth } = require('firebase-admin/auth')
const { getFirestore, FieldValue } = require('firebase-admin/firestore')

const args = process.argv.slice(2)
const email = args.find((arg) => !arg.startsWith('--'))
const revoke = args.includes('--revoke')
const projectFlag = args.indexOf('--project')
const projectId =
  projectFlag >= 0
    ? args[projectFlag + 1]
    : JSON.parse(readFileSync(new URL('../.firebaserc', import.meta.url), 'utf8')).projects.default

if (!email || !projectId) {
  console.error('uso: node scripts/set-admin.mjs <email> [--project <id>] [--revoke]')
  process.exit(2)
}

initializeApp({ credential: applicationDefault(), projectId })
const user = await getAuth().getUserByEmail(email)
const ref = getFirestore().doc(`admins/${user.uid}`)

if (revoke) {
  await ref.delete()
  console.log(`${projectId}: ${user.uid} ya no es admin`)
} else {
  await ref.set({ createdAt: FieldValue.serverTimestamp() }, { merge: true })
  console.log(`${projectId}: ${user.uid} es admin`)
}
