import Head from "next/head";
import Workspace from "../../components/Workspace";
import { Header, Footer } from "../../components/Marketplace";
import Admin from "../../components/admin/Layout";
import { schoolPage } from "../../lib/scholar/read";
import {
  Course,
  Catalog,
  Review,
  Verification,
} from "../../components/scholar/Catalog";
import { Player, Gradebook } from "../../components/scholar/Learning";
import { Editor, NewCourse } from "../../components/scholar/Editor";

export const getServerSideProps = (ctx) => schoolPage(ctx);
const screens = {
  new: NewCourse,
  edit: Editor,
  course: Course,
  students: Gradebook,
  learn: Player,
  verify: Verification,
  review: Review,
};
export default function Scholar(props) {
  const { user, view, id } = props;
  const Screen = screens[view] || Catalog;
  const publicView = ["catalog", "course", "verify"].includes(view);
  const customer = ["learn", "learning", "locked"].includes(view);
  const content = (
    <>
      <Head>
        <title>
          {(props.course?.title || props.title || "Courses") +
            " | AKIBA Scholar"}
        </title>
        {(!publicView || view === "verify") && (
          <meta name="robots" content="noindex,nofollow" />
        )}
      </Head>
      <main className="ak-wrap sc" key={view + id}>
        {view === "locked" ? (
          <section className="sc-panel sc-stack">
            <h1>Course access unavailable</h1>
            <a href="/scholar">Browse courses</a>
            <a href="/support">Get support</a>
          </section>
        ) : (
          <Screen {...props} />
        )}
      </main>
    </>
  );
  if (view === "review")
    return (
      <Admin user={user} section="courses">
        <div className="sc">
          <Review {...props} />
        </div>
      </Admin>
    );
  if (publicView)
    return (
      <div className="akiba">
        <Header user={user} view="discover" />
        {content}
        <Footer />
      </div>
    );
  return (
    <Workspace
      user={user}
      area={customer ? "Customer" : "Vendor"}
      active="courses"
    >
      {content}
    </Workspace>
  );
}
