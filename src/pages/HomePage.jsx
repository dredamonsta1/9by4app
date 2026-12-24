import React from "react";
import ArtistPanel from "../components/ArtistPanel/ArtistPanel";

// HomePage is a thin wrapper around ArtistPanel, which IS the landing
// page — filter strip, rankings, featured artist and its detail boxes all
// render inside it.
//
// A previous version of this comment claimed FiltersBar / TrendingShelf /
// RankView / NewMusicSection were "intentionally retired here" and left as
// orphans pending a cleanup PR. That was wrong: all of them render inside
// ArtistPanel, and anyone trusting it would go looking for landing-page
// work in the wrong file.
//
// The ranking opens the page: #1-20 on a wheel, #21 onward in a list
// (LandingRankings). Below it, two columns: platform content on the left,
// the selected artist and everything about them on the right.
const HomePage = () => <ArtistPanel />;

export default HomePage;
