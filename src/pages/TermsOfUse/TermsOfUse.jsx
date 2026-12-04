import React, { useEffect } from "react";
import styles from "./TermsOfUse.module.css";

const LAST_UPDATED = "December 4, 2026";

// StanBox's DMCA designated agent, exactly as registered with the U.S.
// Copyright Office (DMCA-1088451, effective 2026-12-04, expires 2029-12-04
// unless renewed). The safe harbor needs these details both in the Office's
// directory and on our own site, so if the registration is amended, change
// this to match. /support shows the same agent.
export const DMCA_AGENT = {
  registration: "DMCA-1088451",
  name: "Copyright Agent, StanBox",
  address: "125-14 Irwin Pl, Jamaica, NY 11434",
  phone: "(347) 594-6855",
  email: "copyright@onstanbox.com",
};

const sections = [
  {
    title: "1. Acceptance of Terms",
    body: `By accessing or using stanbox ("the Platform", "we", "us", or "our"), you agree to be bound by these Terms of Use ("Terms"). If you do not agree to these Terms, do not access or use the Platform. These Terms constitute a legally binding agreement between you and stanbox.`,
  },
  {
    title: "2. Eligibility",
    body: `You must be at least 13 years of age to use the Platform. By using stanbox, you represent and warrant that you meet this requirement. Access to the Platform is currently invite-only. Creating an account requires a valid invite code. Sharing, selling, or transferring invite codes is prohibited and may result in account termination.`,
  },
  {
    title: "3. User Accounts",
    body: `You are responsible for maintaining the confidentiality of your account credentials and for all activity that occurs under your account. You agree to notify us immediately of any unauthorized use of your account. We reserve the right to suspend or terminate accounts that violate these Terms, engage in fraudulent activity, or remain inactive for extended periods.`,
  },
  {
    title: "4. User-Generated Content",
    body: `You retain ownership of content you post on stanbox ("User Content"), including text posts, images, and music. By posting User Content, you grant stanbox a non-exclusive, worldwide, royalty-free license to display, distribute, and promote that content on and through the Platform.\n\nYou represent and warrant that: (a) you own or have the necessary rights to post your User Content; (b) your User Content does not infringe any third-party intellectual property, privacy, or publicity rights; and (c) your User Content complies with these Terms.\n\nLyrics and annotations. stanbox only shows song lyrics that the song's own artist has added. If you add lyrics to your songs, you confirm that you wrote them or have the right to publish them, and you agree that other users may annotate them and quote individual lines in their annotations and posts. If you later remove your lyrics, annotations already written stay up, each showing the line it quotes.`,
  },
  {
    title: "5. AI-Powered Content Moderation",
    body: `stanbox uses automated AI systems to detect potentially false, misleading, or harmful content ("Misinformation Detection"). Content flagged by these systems may be labeled, restricted, or removed. AI moderation is supplementary and not infallible — flagged content is subject to human review.\n\nYou acknowledge that automated moderation decisions may occasionally be incorrect. You may appeal a moderation action by contacting us. We reserve the right to make final decisions on all content disputes.`,
  },
  {
    title: "6. Prohibited Conduct",
    body: `You agree not to:\n\n• Post content that is defamatory, obscene, hateful, or harassing\n• Impersonate any person, artist, or entity\n• Upload content that infringes copyrights, trademarks, or other intellectual property rights\n• Spread intentionally false or misleading information about artists or music\n• Attempt to circumvent or manipulate the Platform's ranking or recommendation systems\n• Use the Platform to distribute spam, malware, or unauthorized advertising\n• Scrape, harvest, or systematically collect data from the Platform without written permission\n• Attempt to gain unauthorized access to any part of the Platform or its systems`,
  },
  {
    title: "7. Artist Profiles and Music Data",
    body: `Artist profile data on stanbox — including names, discographies, certifications, and biographical information — is aggregated from public sources for informational purposes. We do not claim ownership of this data and make no guarantees as to its accuracy or completeness.\n\nMuch of this music data comes from MusicBrainz (musicbrainz.org) and ListenBrainz (listenbrainz.org), projects of the MetaBrainz Foundation. MusicBrainz core data is in the public domain (CC0). MusicBrainz genre tags are licensed by the MetaBrainz Foundation under the Creative Commons Attribution-NonCommercial-ShareAlike 3.0 license.\n\nIf you are an artist or represent an artist and believe information is incorrect or wish to claim a profile, please contact us.`,
  },
  {
    title: "8. Intellectual Property",
    body: `The stanbox name, logo, design, and platform software are the exclusive property of stanbox and are protected by applicable intellectual property laws. Nothing in these Terms grants you any right to use stanbox's trademarks, logos, or proprietary content without our prior written consent.\n\nIf you believe content on the Platform infringes your copyright, see section 16 for how to send a notice to our designated agent.`,
  },
  {
    title: "9. Buying Music and Payments",
    body: `stanbox does not sell subscriptions and does not bill you on a recurring basis. Every payment on the Platform is a one-time purchase of a specific release from a specific artist. Creating an account, browsing, ranking artists, and posting are free.\n\nArtists set their own prices. The price is shown before you pay, and that is the amount you are charged. If sales tax or a similar tax applies to your purchase, it will be shown at checkout before you pay. Payments are processed by our payment provider, Stripe — we never receive or store your card details.\n\nWhen you buy a release, you pay stanbox, and stanbox pays the artist their share through Stripe. On each sale, stanbox retains a platform fee — 10% unless we have agreed a different rate with that artist — and the rest goes to the artist. Stripe's card processing fees come out of stanbox's share, not the artist's. Artists are responsible for any income taxes on the payouts they receive.\n\nWhen a purchase completes, the release stays available for download in your library. We will make reasonable efforts to keep it available, but we cannot guarantee indefinite access — an artist may remove a release, or an artist's account may close. We recommend downloading and keeping your own copy of anything you buy.\n\nAll sales are final. We do not offer refunds except where required by law. If a purchase fails, is charged twice, or a file will not download, contact us and we will put it right.\n\nWe may change the standard platform fee, agree different rates with individual artists, or introduce new paid features. We will give reasonable advance notice of any change to the standard fee. Any change applies only to purchases made after it takes effect and never to purchases you have already completed.`,
  },
  {
    title: "10. Purchases and Artist Data Sharing",
    body: `When you buy music from an artist on stanbox, we share your email address and the details of that purchase — the release you bought, the amount paid, and the date — with the artist who sold it. This allows artists to contact you directly about their work, as they would with a direct sale from any independent store.\n\nYour email address is shared only when a purchase completes. Browsing an artist's page, adding an artist to your Top 20, playing a preview, or following activity on the Platform does not share your email address with any artist.\n\nThis sharing cannot be undone after a sale. Once an artist has received your email address through a completed purchase, that disclosure is permanent, and later changes — including removing the artist from your Top 20 or deleting the purchase from your library view — do not retract it. Artists are responsible for honoring your requests to stop contacting you.\n\nYou can see which artists have received your email address at any time on your library page.`,
  },
  {
    title: "11. Termination",
    body: `You may stop using the Platform at any time. We may suspend or terminate your access at any time, with or without notice, for conduct that we determine violates these Terms or is harmful to other users, the Platform, or third parties. Upon termination, your right to use the Platform ceases immediately. Sections that by their nature should survive termination will do so, including Sections 4, 8, 9, 10, 12, 13, and 14.`,
  },
  {
    title: "12. Disclaimers",
    body: `THE PLATFORM IS PROVIDED "AS IS" AND "AS AVAILABLE" WITHOUT WARRANTIES OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NON-INFRINGEMENT. WE DO NOT WARRANT THAT THE PLATFORM WILL BE UNINTERRUPTED, ERROR-FREE, OR FREE OF VIRUSES OR OTHER HARMFUL COMPONENTS.`,
  },
  {
    title: "13. Limitation of Liability",
    body: `TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, STANBOX AND ITS OFFICERS, EMPLOYEES, AND AFFILIATES SHALL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES ARISING OUT OF OR RELATED TO YOUR USE OF THE PLATFORM, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGES. OUR TOTAL LIABILITY TO YOU FOR ANY CLAIM SHALL NOT EXCEED THE AMOUNT YOU PAID TO US IN THE TWELVE MONTHS PRECEDING THE CLAIM, OR $100, WHICHEVER IS GREATER.`,
  },
  {
    title: "14. Governing Law",
    body: `These Terms are governed by the laws of the United States, without regard to conflict of law principles. Any disputes arising under these Terms shall be resolved through binding arbitration on an individual basis. You waive any right to participate in a class action lawsuit or class-wide arbitration against stanbox.`,
  },
  {
    title: "15. Changes to These Terms",
    body: `We may update these Terms from time to time. When we do, we will revise the "Last Updated" date at the top of this page. If changes are material, we will notify you via the Platform or by email. Continued use of the Platform after changes take effect constitutes your acceptance of the revised Terms.`,
  },
  {
    id: "copyright",
    title: "16. Copyright Infringement (DMCA)",
    body: `We respect copyright and respond to notices of alleged infringement under the Digital Millennium Copyright Act (17 U.S.C. § 512). Our designated agent is registered with the U.S. Copyright Office (registration ${DMCA_AGENT.registration}):

${DMCA_AGENT.name}
${DMCA_AGENT.address}
Phone: ${DMCA_AGENT.phone}
Email: ${DMCA_AGENT.email}

To report infringement, send our agent a written notice that includes: (1) your physical or electronic signature; (2) identification of the copyrighted work you claim is infringed, or a representative list if several works are involved; (3) identification of the material you claim is infringing, with enough information for us to find it on the Platform, such as the link to the post, profile, album or track; (4) your name, address, telephone number and email address; (5) a statement that you have a good-faith belief that the use is not authorized by the copyright owner, its agent or the law; and (6) a statement, under penalty of perjury, that the information in your notice is accurate and that you are the copyright owner or are authorized to act on the owner's behalf.

When we receive a valid notice, we will remove or disable access to the material and tell the person who posted it. Knowingly misrepresenting that material is infringing can make you liable for damages (17 U.S.C. § 512(f)).

If you believe material you posted was removed by mistake or misidentification, you may send our agent a counter-notice that includes: (1) your physical or electronic signature; (2) identification of the material that was removed and where it appeared before it was removed; (3) a statement, under penalty of perjury, that you have a good-faith belief the material was removed as a result of mistake or misidentification; and (4) your name, address and telephone number, and a statement that you consent to the jurisdiction of the federal district court for the judicial district in which your address is located (or, if your address is outside the United States, any judicial district in which stanbox may be found) and that you will accept service of process from the person who sent the original notice or their agent. We will send your counter-notice to the person who sent the original notice. Unless they tell us within 10 business days that they have filed a court action to stop the infringement, we may restore the material 10 to 14 business days after we receive your counter-notice.

We will, in appropriate circumstances, terminate the accounts of users who repeatedly infringe copyright.

This address is for copyright notices only. For anything else, see section 17.`,
  },
  {
    title: "17. Contact",
    body: `If you have questions about these Terms or wish to report a violation, email support@onstanbox.com.`,
  },
];

// Links like /terms#copyright arrive by client-side navigation, which
// doesn't scroll to the anchor on its own.
const useScrollToHash = () => {
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);
};

const TermsOfUse = () => {
  useScrollToHash();
  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <header className={styles.header}>
          <h1 className={styles.title}>Terms of Use</h1>
          <p className={styles.meta}>Last updated: {LAST_UPDATED}</p>
          <p className={styles.intro}>
            Welcome to stanbox — a music platform where fans rank the artists
            they care about and artists sell their work directly. Please read
            these Terms carefully before using the Platform.
          </p>
        </header>

        <div className={styles.sections}>
          {sections.map((section) => (
            <section key={section.title} id={section.id} className={styles.section}>
              <h2 className={styles.sectionTitle}>{section.title}</h2>
              {section.body.split("\n\n").map((paragraph, i) => (
                <p key={i} className={styles.body}>
                  {paragraph}
                </p>
              ))}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};

export default TermsOfUse;
