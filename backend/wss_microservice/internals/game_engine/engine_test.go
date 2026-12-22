package game_engine

import (
	"testing"

	wordengine "github.com/logic-gate-sys/wss_service/internals/word_engine"
)

func TestCompletedMatchWordCountsAccumulatesAcrossRounds(t *testing.T) {
	game := &Game{
		CurrentWord: "rate",
		ActiveRoom: ActiveRoom{
			Scores:          []Score{{Id: 7, Name: "player"}},
			UsedWords:       make(map[string]int),
			WordCounts:      make(map[int]int),
			MatchWordCounts: make(map[int]int),
		},
		wordEngine: wordengine.NewWordEngine(""),
	}

	if _, err := game.ScoreSubmission(7, "rate", wordengine.Easy); err != nil {
		t.Fatalf("first round submission failed: %v", err)
	}

	// StartRound resets these round-scoped values. Match totals must survive.
	game.ActiveRoom.UsedWords = make(map[string]int)
	game.ActiveRoom.WordCounts = make(map[int]int)
	game.CurrentWord = "stare"

	if _, err := game.ScoreSubmission(7, "star", wordengine.Medium); err != nil {
		t.Fatalf("second round submission failed: %v", err)
	}

	if got := game.ActiveRoom.WordCounts[7]; got != 1 {
		t.Fatalf("round word count = %d, want 1", got)
	}
	if got := game.CompletedMatchWordCounts()["7"]; got != 2 {
		t.Fatalf("match word count = %d, want 2", got)
	}
}

func TestResetClearsCompletedMatchWordCounts(t *testing.T) {
	game := &Game{
		ActiveRoom: ActiveRoom{
			Scores:          []Score{{Id: 7, Name: "player"}},
			UsedWords:       map[string]int{"rate": 7},
			WordCounts:      map[int]int{7: 1},
			MatchWordCounts: map[int]int{7: 3},
		},
	}
	game.Reset()

	if got := game.CompletedMatchWordCounts()["7"]; got != 0 {
		t.Fatalf("match word count after reset = %d, want 0", got)
	}
}
