import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';

WebBrowser.maybeCompleteAuthSession();

/**
 * Google sends the phone back to Logged at /oauthredirect. The sign-in screen already has the
 * answer from the browser, so this page only steps back to it.
 */
export default function OAuthRedirect() {
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/account');
  }, []);
  return null;
}
