// src/App.jsx
import React, { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { loadUserFromToken, loadPendingClaims, loadPurchases } from "./redux/actions/authActions";
import { ToastContainer } from "react-toastify";
import { setCredentials, logout } from "./store/authSlice";
// import axiosInstance from "./utils/axiosInstance.js";
import { Routes, Route } from "react-router-dom";
import NavBar from "./components/NavBar/NavBar";
import HomePage from "./pages/HomePage";
import ProfilePage from "./pages/profile/ProfilePage";
import Signup from "./components/Signup/Signup.jsx";
import Login from "./components/login/Login.jsx";
import JoinGate from "./components/JoinGate/JoinGate.jsx";
import InviteLanding from "./pages/InviteLanding/InviteLanding.jsx";
import Events from "./components/Events/Events";
import Rooms from "./components/Rooms/Rooms";
import Room from "./components/Rooms/Room";
import AdminDashboard from "./pages/AdminDashboard/AdminDashboard.jsx";
import ProtectedAdminRoute from "./components/ProtectedAdminRoute/ProtectedAdminRoute.jsx";
import WaitlistAdmin from "./components/WaitlistAdmin/WaitlistAdmin.jsx";
import AgentRegister from "./components/Agents/AgentRegister.jsx";
import TermsOfUse from "./pages/TermsOfUse/TermsOfUse.jsx";
import PrivacyPolicy from "./pages/PrivacyPolicy/PrivacyPolicy.jsx";
import Support from "./pages/Support/Support";
import ShrinePreview from "./pages/ShrinePreview/ShrinePreview.jsx";
import QuarterlyChart from "./pages/QuarterlyChart/QuarterlyChart";
import Welcome from "./pages/Welcome/Welcome";
import Crate from "./pages/Crate/Crate";
import LyricsPage from "./pages/Lyrics/LyricsPage";
import BarsPage from "./pages/Lyrics/BarsPage";
import PromptPage from "./pages/Lyrics/PromptPage";
import FirstRunGate from "./components/FirstRunGate/FirstRunGate";
import ContentCreators from "./pages/ContentCreators/ContentCreators.jsx";
import ArtistDashboard from "./pages/ArtistDashboard/ArtistDashboard.jsx";
import ArtistSettings from "./pages/ArtistSettings/ArtistSettings.jsx";
import Library from "./pages/Library/Library.jsx";
import CheckoutReturn from "./pages/CheckoutReturn/CheckoutReturn.jsx";
import Footer from "./components/Footer/Footer.jsx";
import PlayerBar from "./components/PlayerBar/PlayerBar";
import "react-toastify/dist/ReactToastify.css";

import "./App.css";
import Videos from "./pages/Videos/Videos";

const App = () => {
  const dispatch = useDispatch();
  const { token, user } = useSelector((state) => state.auth);

  useEffect(() => {
    if (token && !user) {
      dispatch(loadUserFromToken());
    }
  }, [dispatch, token, user]);

  // Load pending claim requests once the user is hydrated. Drives the
  // "Claim pending review" state on artist pages and the dashboard block.
  useEffect(() => {
    if (token && user && !user.artist_id) {
      dispatch(loadPendingClaims());
    }
  }, [dispatch, token, user]);

  // Load album purchases once hydrated. Drives the "Download" state on
  // artist-page buy buttons and the Library page contents.
  useEffect(() => {
    if (token && user) {
      dispatch(loadPurchases());
    }
  }, [dispatch, token, user]);

  return (
    <div className="app-container">
      <ToastContainer theme="dark" position="bottom-right" />
      {/* Routes zero-artist users into the welcome flow from wherever they
          land, rather than trusting the auth handler that happened to run. */}
      <FirstRunGate />
      <NavBar />
      <main className="content">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/artist/:artistId" element={<HomePage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/profile/:userId" element={<ProfilePage />} />
          <Route path="/signup" element={<JoinGate />} />
          <Route path="/i/:code" element={<InviteLanding />} />
          <Route path="/register" element={<Signup />} />
          <Route path="/login" element={<Login />} />
          <Route path="/events" element={<Events />} />
          <Route path="/videos" element={<Videos />} />
          <Route path="/rooms" element={<Rooms />} />
          <Route path="/rooms/:id" element={<Room />} />
          <Route path="/agents/register" element={<AgentRegister />} />
          <Route path="/terms" element={<TermsOfUse />} />
          {/* Both paths resolve. The App Store Connect privacy URL cannot be
              changed without a new submission, and "/privacy-policy" is the
              more common guess, so neither should 404. */}
          <Route path="/privacy" element={<PrivacyPolicy />} />
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
          {/* The App Store Connect Support URL. /help is the common guess. */}
          <Route path="/support" element={<Support />} />
          <Route path="/help" element={<Support />} />
          <Route path="/content-creators" element={<ContentCreators />} />
          <Route path="/artist-dashboard" element={<ArtistDashboard />} />
          <Route path="/artist-settings" element={<ArtistSettings />} />
          <Route path="/library" element={<Library />} />
          <Route path="/checkout/return" element={<CheckoutReturn />} />
          {/* Story 6 mockup harness — unlinked on purpose. Delete with the
              losing directions once a shrine direction is picked. */}
          {/* Public and shareable — the chart is the artifact with
              outside-world value, unlike an individual's picks. */}
          <Route path="/welcome" element={<Welcome />} />
          {/* Public: a crate that 404s logged out cannot travel. */}
          <Route path="/crate/:slug" element={<Crate />} />
          <Route path="/lyrics/:trackId" element={<LyricsPage />} />
          <Route path="/bars" element={<BarsPage />} />
          <Route path="/bars/prompts/:promptId" element={<PromptPage />} />
          <Route path="/picks" element={<QuarterlyChart />} />
          <Route path="/picks/:year" element={<QuarterlyChart />} />
          <Route path="/picks/:year/:quarter" element={<QuarterlyChart />} />
          <Route path="/shrine-preview" element={<ShrinePreview />} />

          <Route
            path="/admin"
            element={
              <ProtectedAdminRoute>
                <AdminDashboard />
              </ProtectedAdminRoute>
            }
          />
          {/* Your existing admin waitlist route */}
          <Route
            path="/admin/waitlist"
            element={
              <ProtectedAdminRoute>
                <WaitlistAdmin />
              </ProtectedAdminRoute>
            }
          />
        </Routes>
      </main>
      <Footer />
      <PlayerBar />
    </div>
  );
};

export default App;
