import { WEBAPP_URL } from "@calcom/lib/constants";

import RawHtml from "./RawHtml";
import Row from "./Row";

const CommentIE = ({ html = "" }) => <RawHtml html={`<!--[if mso | IE]>${html}<![endif]-->`} />;

/**
 * AIM: logo row at the bottom of every booking/account email.
 * Upstream drew the Cal.diy wordmark (/emails/logo.png, 89x19) linked to the app. Our emails go out
 * as Annuity Gator, so it now shows the dark-ink AG logo (the same asset the app uses on light
 * surfaces, apps/web/public/aim/annuitygator-logo.png, 499x86) linked to annuitygator.com.
 * Email bodies are always white, so the light-ink variant is never needed here.
 * Rendered at 139x24 to keep the 499:86 aspect ratio.
 */
const EMAIL_LOGO_WIDTH = 139;
const EMAIL_LOGO_HEIGHT = 24;

const EmailBodyLogo = () => {
  const image = `${WEBAPP_URL}/aim/annuitygator-logo.png`;

  return (
    <>
      <CommentIE
        html={`</td></tr></table><table align="center" border="0" cellpadding="0" cellspacing="0" class="" style="width:600px;" width="600" ><tr><td style="line-height:0px;font-size:0px;mso-line-height-rule:exactly;"></td>`}
      />
      <div style={{ margin: "0px auto", maxWidth: 600 }}>
        <Row align="center" border="0" style={{ width: "100%" }}>
          <td
            style={{
              direction: "ltr",
              fontSize: "0px",
              padding: "0px",
              textAlign: "center",
            }}>
            <CommentIE
              html={`<table role="presentation" border="0" cellpadding="0" cellspacing="0"><tr><td style="vertical-align:top;width:600px;" >`}
            />
            <div
              className="mj-column-per-100 mj-outlook-group-fix"
              style={{
                fontSize: "0px",
                textAlign: "left",
                direction: "ltr",
                display: "inline-block",
                verticalAlign: "top",
                width: "100%",
              }}>
              <Row border="0" style={{ verticalAlign: "top" }} width="100%">
                <td
                  align="center"
                  style={{
                    fontSize: "0px",
                    padding: "10px 25px",
                    paddingTop: "32px",
                    wordBreak: "break-word",
                  }}>
                  <Row border="0" style={{ borderCollapse: "collapse", borderSpacing: "0px" }}>
                    <td style={{ width: `${EMAIL_LOGO_WIDTH}px` }}>
                      <a href="https://annuitygator.com" target="_blank" rel="noreferrer">
                        <img
                          height={EMAIL_LOGO_HEIGHT}
                          src={image}
                          style={{
                            border: "0",
                            display: "block",
                            outline: "none",
                            textDecoration: "none",
                            height: `${EMAIL_LOGO_HEIGHT}px`,
                            width: "100%",
                            fontSize: "13px",
                          }}
                          width={EMAIL_LOGO_WIDTH}
                          alt="Annuity Gator"
                        />
                      </a>
                    </td>
                  </Row>
                </td>
              </Row>
            </div>
            <CommentIE html="</td></tr></table>" />
          </td>
        </Row>
      </div>
    </>
  );
};

export default EmailBodyLogo;
