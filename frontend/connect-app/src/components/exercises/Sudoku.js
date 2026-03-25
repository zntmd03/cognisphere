import "./Sudoku.css";
import { useTranslation } from "react-i18next";

function SudokuGame() {
  const { t } = useTranslation();
  
  return (
    <div>
      <h1>{t("exercise.sudoku.title")}</h1>
      <p>{t("exercise.sudoku.instruction")}</p>
      <button>{t("exercise.sudoku.newGame")}</button>
      <button>{t("exercise.sudoku.check")}</button>
      <button>{t("exercise.sudoku.solve")}</button>
    </div>
  );
}

  
export default SudokuGame;
