/**
 * The full PhotoSathi logo with its tagline (D-057), for the log-in and
 * sign-up screens. Decorative: the screen title names the app.
 */
import { Image } from "expo-image";

const LOGO = require("../../assets/images/logo-full.png");

export function BrandLogo() {
  return (
    <Image
      source={LOGO}
      accessible={false}
      contentFit="contain"
      style={{ width: "100%", height: 72, alignSelf: "center" }}
    />
  );
}
