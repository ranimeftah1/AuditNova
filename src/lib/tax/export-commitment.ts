import type { Publisher } from "@/lib/audit-file";
import { buildPrintHtml, escapeHtml, openPrintDocument } from "@/lib/export-html-pdf";
import { PAPER } from "@/lib/tax/paper";

/**
 * A draft of the commitment the publisher of an accounting software signs for its
 * users. It says what the application does today, no more; the official model, once
 * published, replaces it. To be read by a lawyer before it is signed.
 */
const MEASURES: [string, string][] = [
  [
    "Inaltérabilité",
    "Une écriture datée d'un mois clôturé ne peut être ni ajoutée, ni modifiée, ni supprimée, quel que soit l'utilisateur. Avant la clôture, toute création, modification ou suppression est consignée dans un journal qui garde la date, l'auteur, l'ancienne et la nouvelle valeur. La réouverture d'un mois, réservée au titulaire du dossier, est consignée de la même façon. Une facture remise à un client se corrige par une facture d'avoir.",
  ],
  [
    "Sécurisation",
    "Chaque utilisateur dispose d'un compte nominatif. Un dossier n'est lisible que par son titulaire et par le comptable qu'il a autorisé. Chaque mois clôturé reçoit un sceau (empreinte SHA-256 de ses écritures et du sceau précédent) ; chaque ligne du journal des modifications contient l'empreinte de la précédente. Une vérification signale toute différence.",
  ],
  [
    "Conservation",
    "Les écritures restent disponibles dans l'application tant que le compte de l'entreprise est ouvert. L'entreprise conserve en outre ses propres copies pendant la durée légale.",
  ],
  [
    "Archivage",
    "Les écritures d'un exercice sont exportables à tout moment dans un fichier CSV lisible sans l'application, accompagné de son empreinte SHA-256 et de la liste des sceaux.",
  ],
];

const blank = (v: string, dots = 46) => (v ? escapeHtml(v) : ".".repeat(dots));

export function printCommitment(p: Omit<Publisher, "file" | "signedOn">) {
  const body = `
  <div class="paper">
    <div class="top">
      <div><h1>Engagement de l'éditeur</h1><div>Logiciel de tenue de comptabilité – code des procédures fiscales, article 20 ter</div></div>
      <div class="ref"><strong>PROJET</strong><div>à faire relire avant signature</div></div>
    </div>
    <p>Je soussigné(e) <b>${blank(p.name)}</b>, ${blank(p.identity)},<br />
    demeurant ou ayant son siège à ${blank(p.address, 70)},<br />
    éditeur du logiciel en ligne <b>AuditNova</b> (www.auditnova.workers.dev),</p>
    <p>m'engage, à l'égard des utilisateurs qui tiennent leur comptabilité avec ce logiciel, sur les points suivants.</p>
    ${MEASURES.map(([t, d]) => `<h3>${t}</h3><p>${d}</p>`).join("")}
    <h3>Portée</h3>
    <p>Le présent engagement porte sur les fonctions de comptabilité du logiciel telles qu'elles existent à la date de signature. Il ne porte pas sur l'exactitude des données saisies par l'utilisateur ni sur ses déclarations. Il est remis à l'utilisateur pour être présenté à l'administration fiscale sur sa demande.</p>
    <p>Contact : ${blank(p.contact)}</p>
    <div class="sign"><div>Fait à .................... le ....................</div><div>Signature et cachet de l'éditeur</div></div>
  </div>`;
  openPrintDocument(
    buildPrintHtml({
      title: "Engagement de l'éditeur (projet)",
      body,
      lang: "fr",
      dir: "ltr",
      extraStyles: `${PAPER} .paper p { margin: 8px 0; } .paper h3 { margin: 12px 0 4px; }`,
    }),
  );
}
