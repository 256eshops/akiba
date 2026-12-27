import Workspace from "../../components/Workspace";
import { loadEvents } from "../../lib/event-pages";
import { Header, Footer } from "../../components/Marketplace";
import ShareHead from "../../components/ShareHead";
import {
  EventList,
  EventDetail,
  MyTickets,
  Receipt,
} from "../../components/Tickets";
import {
  EventEditor,
  Organizer,
  ManageList,
  Door,
} from "../../components/Organizer";

export async function getServerSideProps(ctx) {
  return loadEvents(ctx);
}
const screens = {
  browse: EventList,
  event: EventDetail,
  tickets: MyTickets,
  receipt: Receipt,
  manage: ManageList,
  new: EventEditor,
  edit: EventEditor,
  organizer: Organizer,
  door: Door,
};
const titles = {
  browse: "Events in Uganda",
  tickets: "My tickets",
  receipt: "My booking",
  manage: "Manage events",
  new: "Create event",
  edit: "Edit event",
  organizer: "Event dashboard",
  door: "Check-in",
};
export default function EventPage(props) {
  const { user, view, event, origin, path } = props;
  const Screen = screens[view],
    detail = view === "event";
  const cover = event?.cover?.startsWith("/")
    ? origin + event.cover
    : event?.cover;
  const head = (
    <ShareHead
      title={(detail ? event.title : titles[view]) + " | AKIBA"}
      origin={origin}
      path={detail || view === "browse" ? path : null}
      cover={detail ? cover : null}
      description={
        detail
          ? event.venue + " · " + event.description
          : "Find events, book tickets and host your next gathering on AKIBA."
      }
    />
  );
  const screen = (
    <main className="ak-wrap ev">
      <Screen {...props} />
    </main>
  );
  if (view === "browse" || detail) {
    return (
      <div className="akiba">
        {head}
        <Header user={user} view="events" />
        <main className="ak-wrap ev">
          <nav className="ev-nav" aria-label="Events">
            <a
              href="/events"
              aria-current={view === "browse" ? "page" : undefined}
            >
              Explore events
            </a>
            <a href="/events/tickets">My tickets</a>
            {user?.vendorStatus !== "suspended" && (
              <a href="/events/new">+ Create event</a>
            )}
          </nav>
          <Screen {...props} />
        </main>
        <Footer />
      </div>
    );
  }
  const tickets = ["tickets", "receipt"].includes(view);
  return (
    <Workspace
      user={user}
      area={tickets || !user.roles.includes("vendor") ? "Customer" : "Vendor"}
      active={tickets ? "tickets" : "events"}
    >
      {head}
      {screen}
    </Workspace>
  );
}
