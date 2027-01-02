import React from "react";
import DashboardLayout from "@/Layouts/DashboardLayout";
import Container from "@/Components/Container";
import { Head, useForm, usePage } from "@inertiajs/react";
import Input from "@/Components/Input";
import Button from "@/Components/Button";
import Card from "@/Components/Card";
import Select2 from "@/Components/Select2";
import PhotoInput from "@/Components/PhotoInput";
import Swal from "sweetalert2";
import InputLabel from "@/Components/InputLabel";
import InputError from "@/Components/InputError";
export default function Create({ auth }) {
    // destruct roles from usepage props
    const { roles } = usePage().props;

    // define state with helper inertia
    const { data, setData, post, errors } = useForm({
        name: "",
        email: "",
        selectedRoles: [],
        password: "",
        password_confirmation: "",
        photo: null,
    });

    const formattedRoles = roles.map((role) => ({
        value: role.name,
        label: role.name,
    }));

    const handleSelectedRoles = (selected) => {
        if (!selected) {
            setData("selectedRoles", []);
            return;
        }

        const selectedValues = Array.isArray(selected)
            ? selected.map((option) => option.value)
            : [selected.value];

        setData("selectedRoles", selectedValues);
    };

    // define method handleStoreData
    const handleStoreData = async (e) => {
        e.preventDefault();

        post(route("users.store"), {
            onSuccess: () => {
                Swal.fire({
                    title: "Success!",
                    text: "Data created successfully!",
                    icon: "success",
                    showConfirmButton: false,
                    timer: 1500,
                });
            },
        });
    };

    return (
        <DashboardLayout>
            <Head title={"Create Users"} />
            <Container>
                <Card title={"Create new user"}>
                    <form onSubmit={handleStoreData}>
                        <div className="mb-4">
                            <Input
                                label={"Username"}
                                type={"text"}
                                value={data.name}
                                onChange={(e) =>
                                    setData("name", e.target.value)
                                }
                                errors={errors.name}
                                placeholder="Input name user.."
                            />
                        </div>
                        <div className="mb-4">
                            <Input
                                label={"Email"}
                                type={"email"}
                                value={data.email}
                                onChange={(e) =>
                                    setData("email", e.target.value)
                                }
                                errors={errors.email}
                                placeholder="Input email user.."
                            />
                        </div>
                        <div className="mb-4">
                            <Input
                                label={"Password"}
                                type={"password"}
                                value={data.password}
                                onChange={(e) =>
                                    setData("password", e.target.value)
                                }
                                errors={errors.password}
                                placeholder="Input password user.."
                            />
                        </div>
                        <div className="mb-4">
                            <Input
                                label={"Password Confirmation"}
                                type={"password"}
                                value={data.password_confirmation}
                                onChange={(e) =>
                                    setData(
                                        "password_confirmation",
                                        e.target.value,
                                    )
                                }
                                errors={errors.password_confirmation}
                                placeholder="Input password confirmation..."
                            />
                        </div>
                        <div className="mb-4">
                            <InputLabel value="Role" />
                            <Select2
                                onChange={handleSelectedRoles}
                                options={formattedRoles}
                                placeholder="Choose a role..."
                                isMulti={false}
                            />
                            <InputError
                                message={errors.selectedRoles}
                                className="mt-2"
                            />
                        </div>
                        <div className="mb-4">
                            <PhotoInput
                                name={data.name}
                                file={data.photo}
                                onChange={(file) => setData("photo", file)}
                                error={errors.photo}
                            />
                        </div>
                        <div className="flex items-center gap-2">
                            <Button type={"submit"} />
                            <Button
                                type={"cancel"}
                                url={route("users.index")}
                            />
                        </div>
                    </form>
                </Card>
            </Container>
        </DashboardLayout>
    );
}
