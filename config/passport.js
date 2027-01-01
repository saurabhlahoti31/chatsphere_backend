import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import User from '../models/User.js';
import dotenv from 'dotenv';

dotenv.config();

const isGoogleConfigured = process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET;

if (isGoogleConfigured) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: process.env.GOOGLE_CALLBACK_URL || '/api/auth/google/callback',
        proxy: true
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const email = profile.emails && profile.emails[0]?.value;
          if (!email) {
            return done(new Error('No email found in Google profile'), null);
          }

          // 1. Check if user with this googleId exists
          let user = await User.findOne({ googleId: profile.id });
          if (user) {
            return done(null, user);
          }

          // 2. Check if user with this email exists but doesn't have googleId yet (Link accounts)
          user = await User.findOne({ email });
          if (user) {
            user.googleId = profile.id;
            if (!user.avatar) {
              user.avatar = profile.photos && profile.photos[0]?.value;
            }
            await user.save();
            return done(null, user);
          }

          // 3. Create a brand new user
          const username = profile.username || email.split('@')[0] + Math.floor(1000 + Math.random() * 9000);
          user = new User({
            name: profile.displayName || profile.name?.givenName || 'Google User',
            username,
            email,
            googleId: profile.id,
            avatar: profile.photos && profile.photos[0]?.value,
            isOnline: true,
            status: 'online',
          });
          await user.save();
          done(null, user);
        } catch (error) {
          done(error, null);
        }
      }
    )
  );
} else if (!process.env.FIREBASE_PROJECT_ID) {
  console.warn('Google OAuth Credentials and Firebase keys are missing. "Continue with Google" feature will be disabled.');
}

// Passport serialization
passport.serializeUser((user, done) => {
  done(null, user.id);
});

passport.deserializeUser(async (id, done) => {
  try {
    const user = await User.findById(id);
    done(null, user);
  } catch (error) {
    done(error, null);
  }
});

export { isGoogleConfigured };
