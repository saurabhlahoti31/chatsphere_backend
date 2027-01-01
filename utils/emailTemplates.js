/**
 * Generates a premium dark-themed HTML email template for OTP Verification
 * @param {string} name - The recipient's name
 * @param {string} otp - The 6-digit OTP code
 * @param {string} title - Custom header title (optional)
 * @returns {string} Fully responsive styled HTML email
 */
export const getOtpEmailTemplate = (name, otp, title = 'Verify your ChatSphere Account') => {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ChatSphere Verification Code</title>
</head>
<body style="margin: 0; padding: 0; background-color: #0f1011; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #e1e3e6; -webkit-font-smoothing: antialiased;">
  <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #0f1011; padding: 40px 10px;">
    <tr>
      <td align="center">
        <table border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 500px; background-color: #1a1b1e; border-radius: 16px; border: 1px solid rgba(255, 255, 255, 0.08); overflow: hidden; box-shadow: 0 10px 40px rgba(0, 0, 0, 0.45);">
          <!-- Header Banner -->
          <tr>
            <td align="center" style="padding: 40px 20px 20px; background: linear-gradient(135deg, rgba(88, 101, 242, 0.15) 0%, rgba(88, 101, 242, 0.03) 100%);">
              <!-- Brand Logo/Icon -->
              <table border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 16px;">
                <tr>
                  <td align="center" style="background-color: #5865F2; width: 60px; height: 60px; border-radius: 16px; display: inline-block; vertical-align: middle;">
                    <span style="font-size: 32px; line-height: 60px; color: #ffffff;">💬</span>
                  </td>
                </tr>
              </table>
              <h1 style="margin: 0; font-size: 24px; font-weight: 800; color: #ffffff; letter-spacing: -0.5px;">ChatSphere</h1>
            </td>
          </tr>
          
          <!-- Content Body -->
          <tr>
            <td style="padding: 30px 40px 40px;">
              <h2 style="margin-top: 0; margin-bottom: 12px; font-size: 20px; font-weight: 700; color: #ffffff; text-align: center;">${title}</h2>
              <p style="margin: 0 0 24px; font-size: 15px; line-height: 1.6; color: #b5bac1; text-align: center;">
                Hi <strong>${name}</strong>,<br>Thank you for choosing ChatSphere. Use the verification code below to complete your account authentication:
              </p>
              
              <!-- OTP Display Box -->
              <table border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 28px;">
                <tr>
                  <td align="center">
                    <div style="display: inline-block; background-color: #2b2d31; border: 1px solid rgba(88, 101, 242, 0.3); border-radius: 12px; padding: 18px 30px; letter-spacing: 6px; font-size: 32px; font-weight: 800; color: #5865F2; text-shadow: 0 0 10px rgba(88, 101, 242, 0.15); text-align: center; font-family: 'Courier New', Courier, monospace;">
                      ${otp}
                    </div>
                  </td>
                </tr>
              </table>
              
              <!-- Expiry/Warning Alert Box -->
              <div style="background-color: rgba(242, 63, 67, 0.06); border-left: 3px solid #f23f43; border-radius: 4px; padding: 12px 16px; margin-bottom: 28px;">
                <p style="margin: 0; font-size: 13px; line-height: 1.5; color: #f23f43; font-weight: 500;">
                  ⚠️ This code is valid for <strong>10 minutes</strong>. Do not share this OTP with anyone, including ChatSphere support.
                </p>
              </div>
              
              <hr style="border: 0; border-top: 1px solid rgba(255, 255, 255, 0.08); margin-bottom: 24px;">
              
              <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #949ba4; text-align: center;">
                If you did not request this email, please ignore it or contact security.
              </p>
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td align="center" style="padding: 24px; background-color: #111214; border-top: 1px solid rgba(255, 255, 255, 0.05);">
              <p style="margin: 0; font-size: 11px; color: #72767d;">
                &copy; 2026 ChatSphere Inc. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
};
