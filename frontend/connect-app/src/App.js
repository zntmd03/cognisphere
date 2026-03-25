import React from "react";
import './i18n';
import LandingPage from "./components/LandingPage";
import PrimaryHomePage from "./components/PrimaryHomePage";
import SupportHomePage from "./components/SupportHomePage";
import HelpPage from "./components/HelpPage";
import CreateAccount from "./components/CreateAccount";
import Gallery from "./components/Gallery";
import ExerciseSelection from "./components/ExerciseSelection";
import AddPrimary from "./components/AddPrimary";
import AddSupport from "./components/AddSupport";
import ManageSupport from "./components/ManageSupport"
import UploadPage from "./components/UploadPage";
import SpeedProcessing from "./components/exercises/SpeedProcessing";
import MemoryGame from "./components/exercises/MemoryGame";
import ColorMatch from "./components/exercises/ColorMatch";
import WritingExercise from "./components/exercises/WritingExercise";
import OptionsForMatching from "./components/exercises/OptionsForMatching";
import ShapeMatch from "./components/exercises/ShapeMatch";
import Journal from "./components/Journal";
import SurveyPage from "./components/SurveyPage";
import PreSurvey from "./components/PreSurvey";
import EventsExercise from "./components/exercises/EventsExercise";
import WordSearch from "./components/exercises/WordSearch";
import SingleDigitBlitz from "./components/exercises/SingleDigitBlitz";
import MemoryMathInterrupt from "./components/exercises/MemoryMathInterrupt";
import NumberLogicGame from "./components/exercises/NumberLogicGame";
import SpeedListening from "./components/exercises/SpeedListening";
import DifficultyOrderingDemo from "./components/DifficultyOrderingDemo";
// import CrosswordPage from "./components/exercises/CrosswordPage";
import { BrowserRouter as Router, Route, Routes } from "react-router-dom";
import { MediaProvider } from "./components/MediaContext";
import EasyColorMatch from "./components/exercises/EasyColorMatch";
import MediumColorMatch from "./components/exercises/MediumColorMatch";
import OptionsForColor from "./components/exercises/OptionsForColor";
import RequireGalleryImages from "./components/RequiredGalleryImages";
import SudokuGame from "./components/exercises/Sudoku";
import Progress from "./components/Progress"; 
import MyPage from "./components/MyPage";
import { useAuth } from "./context/AuthContext";
import { resolveHomeRoute } from "./utils/authRouting";
import { Navigate } from "react-router-dom";
import { RequirePrimary, RequireSupport } from "./components/auth/RequireRole";

function AppContent() {
  const { token, user } = useAuth();

  // If no token, show landing page
  if (!token) {
    return <LandingPage />;
  }

  // If token exists but no user data, show landing page
  if (!user) {
    return <LandingPage />;
  }

  return <Navigate to={resolveHomeRoute(user)} replace />;
}

function App() {
  return (
    <MediaProvider>
      <Router>
        <Routes>
          <Route path="/" element={<AppContent />} />
          <Route path="/landing" element={<LandingPage />} />
          <Route path="/help" element={<HelpPage />} />
          <Route path="/createAccount" element={<CreateAccount />} />
          <Route path="/survey" element={<SurveyPage />} />
          <Route path="/presurvey" element={<PreSurvey />} />
          <Route path="/mypage" element={<MyPage />} />
          {/* <Route path="/crossword" element={<CrosswordPage />} /> */}

          <Route element={<RequirePrimary />}>
            <Route path="/primaryhomepage" element={<PrimaryHomePage />} />
            <Route path="/gallery" element={<Gallery />} />
            <Route path="/exerciseselection" element={<ExerciseSelection />} />
            <Route path="/addsupport" element={<AddSupport />} />
            <Route path="/managesupport" element={<ManageSupport />} />
            <Route path="/journal" element={<Journal />} />
            <Route path="/speed-processing" element={<SpeedProcessing />} />
            <Route path="/memorygame" element={<MemoryGame />} />
            <Route path="/optionsformatching" element={<OptionsForMatching />} />
            <Route path="/colormatch" element={<ColorMatch />} />
            <Route path="/shapematch" element={<ShapeMatch />} />
            <Route path="/writingexercise" element={<WritingExercise />} />
            <Route path="/eventsexercise" element={<EventsExercise />} />
            <Route path="/wordsearch" element={<WordSearch />} />
            <Route path="/singledigitblitz" element={<SingleDigitBlitz />} />
            <Route path="/easycolormatch" element={<EasyColorMatch />} />
            <Route path="/mediumcolormatch" element={<MediumColorMatch />} />
            <Route path="/optionsforcolor" element={<OptionsForColor />} />
            <Route path="/requiredgalleryimages" element={<RequireGalleryImages />} />
            <Route path="/sudoku" element={<SudokuGame />} />
            <Route path="/progress" element={<Progress />} />
            <Route path="/memory-math-interrupt" element={<MemoryMathInterrupt />} />
            <Route path="/number-logic-game" element={<NumberLogicGame />} />
            <Route path="/speed-listening" element={<SpeedListening />} />
            <Route path="/difficulty-ordering-demo" element={<DifficultyOrderingDemo />} />
          </Route>

          <Route element={<RequireSupport />}>
            <Route path="/supporthomepage" element={<SupportHomePage />} />
            <Route path="/addprimary" element={<AddPrimary />} />
            <Route path="/upload" element={<UploadPage />} />
          </Route>
        </Routes>
      </Router>
    </MediaProvider>
  );
}

export default App;
