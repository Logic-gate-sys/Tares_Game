package ws

import (
	"strings"
	"testing"
	"time"
)

func TestNormalizeChatMessage(t *testing.T) {
	message, err := normalizeChatMessage("  good luck everyone  ")
	if err != nil || message != "good luck everyone" {
		t.Fatalf("expected trimmed message, got %q and error %v", message, err)
	}

	if _, err := normalizeChatMessage("   "); err == nil {
		t.Fatal("expected empty messages to be rejected")
	}
	if _, err := normalizeChatMessage(strings.Repeat("a", maxChatMessageRunes+1)); err == nil {
		t.Fatal("expected overlong messages to be rejected")
	}
	if _, err := normalizeChatMessage("hello\nthere"); err == nil {
		t.Fatal("expected control characters to be rejected")
	}
}

func TestIsAllowedReaction(t *testing.T) {
	if !isAllowedReaction("🔥") || !isAllowedReaction("👏") {
		t.Fatal("expected known quick reactions to be allowed")
	}
	if isAllowedReaction("<script>") || isAllowedReaction("👍👍") {
		t.Fatal("unexpected reaction should be rejected")
	}
}

func TestChatCooldown(t *testing.T) {
	now := time.Now()
	if !canSendChat(time.Time{}, now) {
		t.Fatal("first message should be allowed")
	}
	if canSendChat(now, now.Add(chatCooldown/2)) {
		t.Fatal("message inside cooldown should be rejected")
	}
	if !canSendChat(now, now.Add(chatCooldown)) {
		t.Fatal("message after cooldown should be allowed")
	}
}

func TestReadyCountAndSerialization(t *testing.T) {
	players := map[int32]bool{1: true, 2: false, 3: true}
	if got := readyCount(players); got != 2 {
		t.Fatalf("expected 2 ready players, got %d", got)
	}
	serialized := serializeReadyPlayers(players)
	if serialized["1"] != true || serialized["2"] != false || serialized["3"] != true {
		t.Fatalf("unexpected ready-player snapshot: %#v", serialized)
	}
}
