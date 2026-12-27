import Admin from "../../components/admin/Layout";
import { Catalog } from "../../components/scholar/Catalog";
import { schoolPage } from "../../lib/scholar/read";

export const getServerSideProps = (ctx) => schoolPage(ctx, true);
export default function Courses(props) {
  return (
    <Admin user={props.user} section="courses">
      <div className="sc">
        <Catalog {...props} />
      </div>
    </Admin>
  );
}
