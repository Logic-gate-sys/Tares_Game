package ws

import (
	"testing"

	"github.com/logic-gate-sys/wss_service/internals/events"
)

func TestRoomBroadcastOnlyTargetsCurrentRoomMembers(t *testing.T) {
	member := &client{
		name: "member",
		inGameToClientEvent: make(chan events.GameStateBroadcast, 1),
	}
	otherRoomMember := &client{
		name: "other-room",
		inGameToClientEvent: make(chan events.GameStateBroadcast, 1),
	}
	room := &GameRoom{
		Clients: map[*client]bool{member: true},
	}

	room.broadcastRoomEvent(events.GameStateBroadcast{
		Which: events.ChatMessage,
		Data: map[string]any{"message": "hello"},
	})

	select {
	case event := <-member.inGameToClientEvent:
		if event.Which != events.ChatMessage {
			t.Fatalf("expected chat event, got %q", event.Which)
		}
	default:
		t.Fatal("expected current room member to receive the event")
	}

	select {
	case <-otherRoomMember.inGameToClientEvent:
		t.Fatal("event must not reach a client outside this room")
	default:
	}
}

func TestFindRoomClientUsesAuthenticatedUserID(t *testing.T) {
	member := &client{UserId: 21, name: "first"}
	another := &client{UserId: 22, name: "second"}
	room := &GameRoom{Clients: map[*client]bool{member: true, another: true}}

	if got := room.findRoomClient("22"); got != another {
		t.Fatal("expected lookup by authenticated user ID to return the matching room member")
	}
	if got := room.findRoomClient("999"); got != nil {
		t.Fatal("expected non-member lookup to fail")
	}
}
